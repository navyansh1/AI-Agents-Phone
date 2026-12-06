package expo.modules.phoneagent

import com.google.android.gms.tasks.Tasks
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.TimeZone
import java.util.concurrent.TimeUnit

/**
 * Everything that used to run on the Cloud Run server, now on the phone: call skills (Maps
 * search, call batches, web answers, caller memory, bookings), batch reports, the Ask DialSonic
 * assistant, knowledge-base compiling and the minute-by-minute chores (spend cap, follow-ups,
 * evening digest). Talks to Firestore as the owner and to Gemini/Places with keys saved on the
 * phone. All calls block; run them off the main thread.
 */
class OnPhone(private val context: android.content.Context, private val base: DocumentReference, private val cfg: () -> JSONObject,
              /** Sends an SMS from the phone's SIM (number in E.164, text). */
              private val sms: ((String, String) -> Unit)? = null) {
    private val http = OkHttpClient.Builder().callTimeout(60, TimeUnit.SECONDS).build()
    private fun <T> await(t: com.google.android.gms.tasks.Task<T>): T = Tasks.await(t, 30, TimeUnit.SECONDS)
    private fun col(name: String) = base.collection(name)

    // ---------- Gemini and Places ----------
    private fun model() = cfg().optString("skillModel").ifBlank { cfg().optString("summaryModel", "gemini-3.8-flash") }
    private fun generate(body: JSONObject): JSONObject {
        val key = cfg().optString("geminiKey").ifBlank { error("Gemini key missing") }
        http.newCall(Request.Builder().url("https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent")
            .header("x-goog-api-key", key).post(body.toString().toRequestBody("application/json".toMediaType())).build()).execute().use { r ->
            val data = JSONObject(r.body?.string()?.ifBlank { "{}" } ?: "{}")
            if (!r.isSuccessful) error(data.optJSONObject("error")?.optString("message") ?: "Gemini ${r.code}")
            return data.optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content") ?: JSONObject().put("role", "model").put("parts", JSONArray())
        }
    }
    private fun text(content: JSONObject): String {
        val parts = content.optJSONArray("parts") ?: return ""
        return (0 until parts.length()).joinToString("") { parts.getJSONObject(it).optString("text") }.trim()
    }
    fun ask(prompt: String, extra: JSONObject = JSONObject(), inline: JSONObject? = null): String {
        val parts = JSONArray(); if (inline != null) parts.put(JSONObject().put("inline_data", inline)); parts.put(JSONObject().put("text", prompt))
        val body = JSONObject(extra.toString()).put("contents", JSONArray().put(JSONObject().put("role", "user").put("parts", parts)))
        return text(generate(body))
    }

    private fun e164(raw: String?): String? {
        val d = raw?.filter { it.isDigit() || it == '+' } ?: return null
        return when { d.matches(Regex("\\+[1-9][0-9]{7,14}")) -> d; d.length == 10 -> "+91$d"; d.length == 12 && d.startsWith("91") -> "+$d"; else -> null }
    }
    /** The owner's own numbers (Settings → owner numbers, plus the transfer number). */
    private fun isOwnerNumber(raw: String?) = e164(raw)?.let { n ->
        (cfg().optString("ownerNumbers").split(',') + cfg().optString("humanNumber")).any { e164(it.trim()) == n }
    } == true

    private fun places(query: String, limit: Int, near: String?, location: String?): JSONArray {
        val key = cfg().optString("placesKey").ifBlank { error("Places search needs a Google Places key in DialSonic settings") }
        val body = JSONObject().put("textQuery", if (!near.isNullOrBlank()) "$query near $near" else query).put("pageSize", 20)
        val ll = location?.split(",")?.mapNotNull { it.trim().toDoubleOrNull() }
        if (near.isNullOrBlank() && ll?.size == 2) body.put("locationBias", JSONObject().put("circle", JSONObject()
            .put("center", JSONObject().put("latitude", ll[0]).put("longitude", ll[1])).put("radius", 8000)))
        http.newCall(Request.Builder().url("https://places.googleapis.com/v1/places:searchText").header("X-Goog-Api-Key", key)
            .header("X-Goog-FieldMask", "places.displayName,places.formattedAddress,places.internationalPhoneNumber,places.rating,places.userRatingCount,places.currentOpeningHours.openNow")
            .post(body.toString().toRequestBody("application/json".toMediaType())).build()).execute().use { r ->
            check(r.isSuccessful) { "Places search failed (${r.code})" }
            val all = JSONObject(r.body!!.string()).optJSONArray("places") ?: JSONArray()
            val out = JSONArray()
            for (i in 0 until all.length()) {
                val p = all.getJSONObject(i); val phone = e164(p.optString("internationalPhoneNumber")) ?: continue
                out.put(JSONObject().put("name", p.optJSONObject("displayName")?.optString("text")).put("phone", phone).put("address", p.optString("formattedAddress"))
                    .put("rating", p.opt("rating")).put("reviews", p.opt("userRatingCount")).put("openNow", p.optJSONObject("currentOpeningHours")?.opt("openNow")))
                if (out.length() >= limit.coerceIn(1, 10)) break
            }
            return out
        }
    }

    // ---------- Feature switches (users/{uid}/settings/features) ----------
    data class Features(val filler: Boolean, val humanOnRequest: Boolean, val rememberCallers: Boolean, val bookings: Boolean,
                        val bookingStart: Int, val bookingEnd: Int, val slotMinutes: Int, val spendCap: Int, val followUp: String,
                        val updatedAt: Long, val pausedOn: String)
    fun features(): Features {
        val d = await(col("settings").document("features").get()).data ?: emptyMap()
        fun b(k: String, def: Boolean) = d[k] as? Boolean ?: def
        fun n(k: String, def: Int) = (d[k] as? Number)?.toInt() ?: def
        return Features(b("filler", true), b("humanOnRequest", true), b("rememberCallers", true), b("bookings", false),
            n("bookingStart", 10), n("bookingEnd", 18), n("slotMinutes", 30), n("spendCap", 0), d["followUp"] as? String ?: "digest",
            (d["updatedAt"] as? Number)?.toLong() ?: 0, d["pausedOn"] as? String ?: "")
    }
    fun behaviourRules(f: Features): String {
        val rules = mutableListOf<String>()
        if (f.filler) rules += "Before using a tool or looking something up, say a short natural filler first (\"one moment, let me check\") so the caller never hears silence."
        if (f.humanOnRequest) rules += "If the caller says \"human\", \"person\", \"agent\" or asks for the owner, stop and call transfer_to_human at once. If that fails, take a message."
        if (f.bookings) rules += "You can book appointments between ${f.bookingStart}:00 and ${f.bookingEnd}:00 in ${f.slotMinutes}-minute slots: check_availability first, confirm name, number, date, time and reason with the caller, then book_appointment."
        if (!f.rememberCallers) rules += "Do not save notes about callers."
        return if (rules.isEmpty()) "" else "## How to handle calls\n" + rules.joinToString("\n") { "- $it" } + "\n"
    }

    // ---------- Skill declarations (Gemini function format) ----------
    private fun prop(type: String, desc: String) = JSONObject().put("type", type).put("description", desc)
    private fun decl(name: String, desc: String, props: Map<String, JSONObject> = emptyMap(), required: List<String> = emptyList()) =
        JSONObject().put("name", name).put("description", desc).put("parameters", JSONObject().put("type", "OBJECT")
            .put("properties", JSONObject().also { o -> props.forEach { (k, v) -> o.put(k, v) } }).put("required", JSONArray(required)))
    private val remember = decl("remember", "Save a useful fact about this caller for future calls (name, preference, request).", mapOf("note" to prop("STRING", "The fact to remember")), listOf("note"))
    private val recall = decl("recall", "Read what was saved about this caller in earlier calls.")
    private val ownerOnly = listOf(
        decl("schedule_call", "Have the phone call one number later, e.g. a reminder or follow-up. Use queue_calls for calls that should start now.",
            mapOf("number" to prop("STRING", "Phone number"), "mission" to prop("STRING", "What to say or achieve"), "in_minutes" to prop("NUMBER", "Minutes from now, 1-10080")), listOf("number", "mission", "in_minutes")),
        decl("lookup_contact", "Find matching names and phone numbers in the owner's Android contacts. Ask which person or number when ambiguous. Never guess.", mapOf("name" to prop("STRING","Name as spoken")), listOf("name")),
        decl("reschedule_call", "Move a pending calling task after the owner confirms the new time. Use task_status for its ID.", mapOf("id" to prop("STRING","Pending task ID"),"in_minutes" to prop("NUMBER","Minutes from now")), listOf("id","in_minutes")),
        decl("task_status", "Find queued and attempted calls by destination number, newest first.", mapOf("number" to prop("STRING","Destination")), listOf("number")),
        decl("find_businesses", "Search Google Maps for businesses with phone numbers near the owner or in a named area, e.g. 'car battery shop'.",
            mapOf("query" to prop("STRING", "What to look for"), "near" to prop("STRING", "Optional area or city"), "limit" to prop("NUMBER", "1-10, default 5")), listOf("query")),
        decl("queue_calls", "Queue calls the phone makes one after another. Write a complete mission for the voice AI: what to ask, exact details (model, year, part), facts to collect (price, availability, delivery, location) and how to negotiate. When all calls finish, the owner automatically gets a report and a call back.",
            mapOf("numbers" to JSONObject().put("type", "ARRAY").put("items", JSONObject().put("type", "STRING")).put("description", "Phone numbers"),
                "mission" to prop("STRING", "Instructions for each call"), "goal" to prop("STRING", "The owner's request in their words, for the report")), listOf("numbers", "mission")),
        decl("call_results", "Get the status and summaries of calls in a batch queued earlier.", mapOf("batch_id" to prop("STRING", "Batch id from queue_calls")), listOf("batch_id")),
        decl("recent_calls", "Recent calls with outcome and summary, newest first; optionally only one number.",
            mapOf("number" to prop("STRING", "Optional phone number"), "limit" to prop("NUMBER", "1-10, default 5"))),
        decl("list_bookings", "Upcoming appointments and meetings, optionally for one date (YYYY-MM-DD).", mapOf("date" to prop("STRING", "Optional date"))),
        decl("web_answer", "Answer a question with live Google Search and Maps: prices, facts, opening hours, news, distances and travel time from where the phone is.", mapOf("question" to prop("STRING", "The question")), listOf("question")),
        decl("send_sms", "Send a text message (SMS) from this phone to any number, e.g. the owner or a shop.",
            mapOf("to" to prop("STRING", "Phone number"), "text" to prop("STRING", "The message")), listOf("to", "text")),
    )
    /** Callers may only receive a text themselves (address, confirmation), never send to others. */
    private val callerSms = decl("send_sms", "Send this caller a text message (SMS), e.g. an address, price list or booking confirmation.",
        mapOf("text" to prop("STRING", "The message")), listOf("text"))
    private val bookingSkills = listOf(
        decl("check_availability", "List free appointment slots on a date (YYYY-MM-DD, India time).", mapOf("date" to prop("STRING", "Date as YYYY-MM-DD")), listOf("date")),
        decl("book_appointment", "Book a confirmed appointment slot for the caller.", mapOf("date" to prop("STRING", "YYYY-MM-DD"), "time" to prop("STRING", "HH:MM, 24-hour"),
            "name" to prop("STRING", "Caller's name"), "reason" to prop("STRING", "What it is for")), listOf("date", "time", "name")),
    )
    /** Skills offered on a live call, following the owner's switches. */
    fun skills(owner: Boolean): JSONArray {
        val f = features()
        val list = mutableListOf<JSONObject>()
        if (f.rememberCallers) list += remember
        list += decl("save_enquiry", "Save a caller enquiry for the owner after confirming the details.", mapOf("name" to prop("STRING","Caller name"), "organization" to prop("STRING","Organization if given"), "request" to prop("STRING","Request, budget, deadline and urgency as stated"), "next_step" to prop("STRING","Agreed next step")), listOf("request","next_step"))
        list += decl("schedule_callback", "Schedule a callback to the current number.", mapOf("minutes" to prop("NUMBER","Minutes from now"),"note" to prop("STRING","Reason")), listOf("minutes"))
        list += recall
        if (owner) list += ownerOnly else if (sms != null) list += callerSms
        if (f.bookings) list += bookingSkills
        return JSONArray(list)
    }

    /** The current call so far, fragments joined by speaker, last ~1,500 characters. */
    private fun conversation(callId: String?): String {
        if (callId == null) return ""
        val lines = mutableListOf<Pair<String, String>>()
        runCatching { await(col("calls").document(callId).collection("turns").orderBy("sequence").get()).documents }.getOrNull()?.forEach { d ->
            val role = d.getString("role") ?: return@forEach; val t = d.getString("text")?.trim().orEmpty()
            if (role == "system" || t.isEmpty()) return@forEach
            if (lines.lastOrNull()?.first == role) lines[lines.size - 1] = role to (lines.last().second + " " + t) else lines += role to t
        }
        if (lines.isEmpty()) return ""
        val text = lines.joinToString("\n") { (r, t) -> (if (r == "agent") "You: " else "They: ") + t }
        return ". Earlier conversation:\n" + text.takeLast(1500)
    }

    private val recentBatches = java.util.concurrent.ConcurrentHashMap<String, Pair<String, Long>>()
    data class Ctx(val deviceId: String, val callNumber: String, val owner: Boolean, val location: String, val source: String = "owner-call", val callId: String? = null)

    private fun command(deviceId: String, to: String, mission: String, extra: Map<String, Any?>): String {
        val now = System.currentTimeMillis()
        val doc = mutableMapOf<String, Any?>("deviceId" to deviceId, "type" to "call", "to" to to, "mission" to mission.take(2900),
            "status" to "pending", "createdAt" to now, "expiresAt" to now + 15 * 60_000, "addToAllowlist" to true)
        doc.putAll(extra)
        return await(col("commands").add(doc)).id
    }

    /** Runs one skill and returns its JSON result for Gemini. */
    fun runSkill(name: String, args: JSONObject, ctx: Ctx): JSONObject = runCatching {
        val f = features()
        val allowed = (0 until skills(ctx.owner).length()).any { skills(ctx.owner).getJSONObject(it).optString("name") == name }
        if (!allowed) return JSONObject().put("error", "Skill $name is not available on this call")
        val contact = col("contacts").document((e164(ctx.callNumber) ?: "unknown").removePrefix("+"))
        when (name) {
            "schedule_callback", "schedule_call" -> {
                val callback = name == "schedule_callback"
                val to = e164(if (callback) ctx.callNumber else args.optString("number")) ?: return JSONObject().put("error", "Invalid phone number")
                val due = System.currentTimeMillis() + args.optInt(if (callback) "minutes" else "in_minutes", 5).coerceIn(1, 10080) * 60_000L
                val hour = Calendar.getInstance().apply { timeInMillis = due }.get(Calendar.HOUR_OF_DAY)
                val config = cfg()
                require(isOwnerNumber(to) || hour in config.optInt("startHour",9) until config.optInt("endHour",20)) { "Outside calling hours. Offer another time." }
                val asked = if (callback) args.optString("note").ifBlank { "Return the requested call" } else args.optString("mission")
                require(asked.isNotBlank()) { "Missing call purpose" }
                // A call-back to the same person carries what was said, so the next call knows why it is happening.
                val mission = if (callback || isOwnerNumber(to)) asked + conversation(ctx.callId) else asked
                val id = command(ctx.deviceId, to, mission, mapOf("notBefore" to due, "expiresAt" to due + 15 * 60_000, "source" to if (callback) "callback" else ctx.source))
                JSONObject().put("scheduled", true).put("id", id)
            }
            "lookup_contact" -> {
                val name = args.optString("name").trim()
                require(name.isNotEmpty()) { "Ask for a contact name" }
                val uri = android.net.Uri.withAppendedPath(android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_FILTER_URI, android.net.Uri.encode(name))
                val matches = JSONArray()
                val seen = mutableSetOf<Pair<String,String>>()
                context.contentResolver.query(uri, arrayOf("display_name","data1"), null, null, "display_name ASC")?.use { c ->
                    while (c.moveToNext() && matches.length() < 11) {
                        val label = c.getString(0) ?: continue
                        val number = e164(c.getString(1)) ?: continue
                        if (seen.add(label to number)) matches.put(JSONObject().put("name",label).put("number",number))
                    }
                } ?: error("Phone book unavailable")
                if (matches.length() > 10) JSONObject().put("clarify","Ask for a more specific name") else JSONObject().put("matches",matches)
            }
            "reschedule_call" -> {
                val due = System.currentTimeMillis() + args.getInt("in_minutes").also { require(it in 1..10080) } * 60000L
                val hour = Calendar.getInstance().apply { timeInMillis = due }.get(Calendar.HOUR_OF_DAY)
                val old = col("commands").document(args.getString("id"))
                val target = await(old.get()).getString("to")
                require(isOwnerNumber(target) || hour in cfg().optInt("startHour",9) until cfg().optInt("endHour",20)) { "Outside configured calling hours" }
                val replacement = col("commands").document()
                await(base.firestore.runTransaction { tx ->
                    val record = tx.get(old)
                    require(record.getString("status") == "pending" && record.getString("type") == "call" && record.getString("deviceId") == ctx.deviceId) { "Task is no longer pending on this phone" }
                    tx.update(old, "status", "rescheduled")
                    tx.set(replacement, record.data.orEmpty() + mapOf("createdAt" to System.currentTimeMillis(), "notBefore" to due, "expiresAt" to due + 900000L))
                    replacement.id
                })
                JSONObject().put("scheduled",true).put("id",replacement.id)
            }
            "task_status" -> {
                val number = e164(args.optString("number")) ?: error("Invalid number")
                val records = await(col("commands").whereEqualTo("to",number).get()).documents
                    .filter { it.getString("deviceId") == ctx.deviceId }.sortedByDescending { it.getLong("createdAt") }.take(5)
                JSONObject().put("tasks",JSONArray(records.map { JSONObject().put("id",it.id).put("status",it.getString("status")).put("error",it.getString("error")).put("due",it.getLong("notBefore")).put("mission",it.getString("mission")?.take(250)) }))
            }
            "save_enquiry" -> {
                val id = ctx.callId ?: error("An active call is required")
                val fields = listOf("name","organization","request","next_step").associateWith { args.optString(it).trim().take(800) }
                require(!fields["request"].isNullOrBlank() && !fields["next_step"].isNullOrBlank()) { "Missing enquiry or next step" }
                await(col("calls").document(id).set(mapOf("enquiry" to fields, "enquiryText" to fields.values.filter { it.isNotBlank() }.joinToString(" · ")),SetOptions.merge()))
                JSONObject().put("saved",true)
            }
            "remember" -> {
                val old = await(contact.get()).getString("notes") ?: ""
                await(contact.set(mapOf("notes" to (if (old.isBlank()) "" else "$old\n") + args.optString("note").take(500), "updatedAt" to System.currentTimeMillis()), SetOptions.merge()))
                JSONObject().put("saved", true)
            }
            "recent_calls" -> {
                val only = e164(args.optString("number"))
                val n = args.optInt("limit", 5).coerceIn(1, 10)
                // Filter on the phone: equality plus ordering would need a composite index.
                // Match on the last 10 digits so +91, 0-prefixed and plain numbers all find the same person.
                val tail = only?.filter { it.isDigit() }?.takeLast(10)
                val docs = (if (tail != null) await(col("calls").orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING).limit(150).get()).documents
                        .filter { (it.getString("to") ?: "").filter { ch -> ch.isDigit() }.endsWith(tail) }
                    else await(col("calls").orderBy("createdAt", com.google.firebase.firestore.Query.Direction.DESCENDING).limit(n.toLong()).get()).documents)
                    .sortedByDescending { it.getLong("createdAt") ?: 0 }.take(n)
                JSONObject().put("calls", JSONArray(docs.map { d -> JSONObject().put("number", Caller.pretty(d.getString("to"))).put("name", Caller.name(context, d.getString("to"))).put("direction", d.getString("direction"))
                    .put("status", d.getString("status")).put("when", java.text.SimpleDateFormat("EEE d MMM h:mm a", java.util.Locale.ENGLISH).format(java.util.Date(d.getLong("createdAt") ?: 0)))
                    .put("summary", (d.getString("summary") ?: d.getString("mission") ?: "").replace("**", "").take(400)) }))
            }
            "list_bookings" -> {
                val day = args.optString("date").takeIf { it.matches(Regex("\\d{4}-\\d{2}-\\d{2}")) }
                val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
                val docs = await(if (day != null) col("bookings").whereEqualTo("date", day).get() else col("bookings").whereGreaterThanOrEqualTo("date", today).limit(30).get()).documents
                JSONObject().put("bookings", JSONArray(docs.filter { it.getString("status") != "cancelled" }.sortedBy { (it.getString("date") ?: "") + (it.getString("time") ?: "") }.take(15)
                    .map { JSONObject().put("date", it.getString("date")).put("time", it.getString("time")).put("name", it.getString("name")).put("reason", it.getString("reason")).put("phone", it.getString("phone")) }))
            }
            "recall" -> JSONObject().put("notes", await(contact.get()).getString("notes") ?: "Nothing saved yet.")
            "find_businesses" -> JSONObject().put("results", places(args.optString("query"), args.optInt("limit", 5), args.optString("near"), ctx.location))
            "queue_calls" -> {
                val nums = args.optJSONArray("numbers") ?: JSONArray()
                val numbers = (0 until nums.length()).mapNotNull { e164(nums.optString(it)) }.distinct().take(10)
                if (numbers.isEmpty()) return JSONObject().put("error", "No valid phone numbers")
                // Gemini can repeat a tool call after an interruption; don't queue the same batch twice.
                val key = numbers.sorted().joinToString(",")
                recentBatches.entries.removeIf { System.currentTimeMillis() - it.value.second > 3 * 60_000 }
                recentBatches[key]?.let { return JSONObject().put("batch_id", it.first).put("queued", numbers.size).put("note", "Already queued; not queued again.") }
                val batch = "b" + java.lang.Long.toString(System.currentTimeMillis(), 36)
                recentBatches[key] = Pair(batch, System.currentTimeMillis())
                // Calling hours protect other people. Outside them, the batch waits for the next start instead of failing at dial time.
                val config = cfg(); val start = config.optInt("startHour", 9); val end = config.optInt("endHour", 20)
                val now = Calendar.getInstance(); val hour = now.get(Calendar.HOUR_OF_DAY)
                val waits = numbers.any { !isOwnerNumber(it) } && hour !in start until end
                val startAt = if (!waits) System.currentTimeMillis() else (now.clone() as Calendar).apply {
                    if (hour >= end) add(Calendar.DAY_OF_YEAR, 1)
                    set(Calendar.HOUR_OF_DAY, start); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
                }.timeInMillis
                numbers.forEachIndexed { i, to ->
                    command(ctx.deviceId, to, args.optString("mission"), mapOf("notBefore" to startAt, "expiresAt" to startAt + (20 + i * 8) * 60_000L,
                        "batchId" to batch, "source" to ctx.source, "request" to args.optString("goal").ifBlank { args.optString("mission") }.take(1000)))
                }
                val at = java.text.SimpleDateFormat("EEE h:mm a", java.util.Locale.ENGLISH).format(java.util.Date(startAt))
                JSONObject().put("batch_id", batch).put("queued", numbers.size)
                    .put("note", (if (waits) "It is outside calling hours ($start:00 to $end:00), so the calls start at $at. Tell the owner. " else "Calls start one after another. ") +
                        "When all are done, DialSonic writes a report and calls the owner with it, so do not schedule a separate callback.")
            }
            "call_results" -> {
                val out = JSONArray()
                for (c in await(col("commands").whereEqualTo("batchId", args.optString("batch_id")).get()).documents) {
                    val call = c.getString("callId")?.takeIf { it.isNotBlank() }?.let { await(col("calls").document(it).get()) }
                    out.put(JSONObject().put("to", c.getString("to")).put("command", c.getString("status")).put("call", call?.getString("status"))
                        .put("summary", call?.getString("summary") ?: if (call != null) "summary pending" else null).put("error", c.getString("error") ?: call?.getString("error")))
                }
                JSONObject().put("batch_id", args.optString("batch_id")).put("calls", out)
            }
            "send_sms" -> {
                val send = sms ?: return JSONObject().put("error", "SMS is not available")
                // Callers can only text themselves; the owner (and assistant) can text anyone.
                val to = if (ctx.owner) e164(args.optString("to")) else e164(ctx.callNumber)
                val text = args.optString("text").trim().take(1000)
                if (to == null || text.isEmpty()) return JSONObject().put("error", "Need a valid number and a message")
                send(to, text)
                runCatching { await(col("calls").document("sms-" + System.currentTimeMillis()).set(mapOf("direction" to "sms", "to" to to, "status" to "completed",
                    "summary" to text, "createdAt" to System.currentTimeMillis(), "durationSeconds" to 0))) }
                JSONObject().put("sent", true).put("to", to)
            }
            "web_answer" -> {
                // Owner only: give the search the phone's position so "distance to the airport" or "nearest pharmacy"
                // has a starting point; Google Maps grounding answers distances and travel times.
                val ll = ctx.location.takeIf { ctx.owner }.orEmpty().split(",").mapNotNull { it.trim().toDoubleOrNull() }.takeIf { it.size == 2 }
                val here = ll?.let { " The person asking is at latitude ${it[0]}, longitude ${it[1]}; treat that as 'here' and give distance and typical drive time when relevant." } ?: ""
                val prompt = "Answer briefly for a phone conversation (2-4 sentences, include numbers/prices if relevant).$here Question: " + args.optString("question").take(1000)
                val search = JSONObject().put("google_search", JSONObject())
                val answer = if (ll != null) runCatching {
                    ask(prompt, JSONObject().put("tools", JSONArray().put(search).put(JSONObject().put("googleMaps", JSONObject())))
                        .put("toolConfig", JSONObject().put("retrievalConfig", JSONObject().put("latLng", JSONObject().put("latitude", ll[0]).put("longitude", ll[1])))))
                }.getOrNull() else null
                JSONObject().put("answer", answer?.takeIf { it.isNotBlank() } ?: ask(prompt, JSONObject().put("tools", JSONArray().put(search))))
            }
            "check_availability", "book_appointment" -> {
                val date = args.optString("date").take(10)
                if (!date.matches(Regex("\\d{4}-\\d{2}-\\d{2}"))) return JSONObject().put("error", "Use a date like 2026-12-06")
                val taken = await(col("bookings").whereEqualTo("date", date).get()).documents.filter { it.getString("status") != "cancelled" }.mapNotNull { it.getString("time") }
                val free = mutableListOf<String>()
                var m = f.bookingStart * 60
                while (m + f.slotMinutes <= f.bookingEnd * 60) { val t = "%02d:%02d".format(m / 60, m % 60); if (t !in taken) free += t; m += f.slotMinutes }
                if (name == "check_availability") return JSONObject().put("date", date).put("free", JSONArray(free))
                val time = args.optString("time").take(5)
                if (time !in free) return JSONObject().put("error", "That slot is not free").put("free", JSONArray(free))
                await(col("bookings").add(mapOf("date" to date, "time" to time, "name" to args.optString("name").take(80), "reason" to args.optString("reason").take(300),
                    "phone" to (e164(ctx.callNumber) ?: ""), "status" to "booked", "createdAt" to System.currentTimeMillis())))
                JSONObject().put("booked", true).put("date", date).put("time", time)
            }
            else -> JSONObject().put("error", "Unknown skill")
        }
    }.getOrElse { JSONObject().put("error", it.message ?: "Skill failed") }

    // ---------- Knowledge base ----------
    private val kb get() = col("knowledge")
    fun compileKnowledge(): JSONObject {
        val prompt = await(kb.document("settings").get()).getString("prompt") ?: ""
        val sb = StringBuilder(behaviourRules(features()))
        if (prompt.isNotBlank()) sb.append("## Instructions and context\n$prompt\n")
        for (f in await(kb.document("settings").collection("files").orderBy("createdAt").get()).documents) sb.append("\n## File: ${f.getString("name")}\n${f.getString("text")}\n")
        val text = sb.toString()
        await(kb.document("compiled").set(mapOf("text" to text.take(60000), "chars" to text.length, "truncated" to (text.length > 60000), "updatedAt" to System.currentTimeMillis())))
        return JSONObject().put("chars", text.length).put("truncated", text.length > 60000)
    }
    fun savePrompt(prompt: String): JSONObject {
        await(kb.document("settings").set(mapOf("prompt" to prompt.take(200_000), "updatedAt" to System.currentTimeMillis()), SetOptions.merge()))
        return compileKnowledge()
    }
    /** `text` is given for spreadsheets/CSV parsed in the app; PDFs, images and documents are read by Gemini. */
    fun addFile(name: String, mime: String, base64: String, given: String?): JSONObject {
        val text = (given?.takeIf { it.isNotBlank() } ?: ask("Extract all information from this file as plain text for a phone assistant's knowledge base. Keep every price, product, policy, name, number and table row. No commentary.",
            inline = JSONObject().put("mime_type", mime.ifBlank { "application/pdf" }).put("data", base64))).take(200_000)
        val ref = await(kb.document("settings").collection("files").add(mapOf("name" to name.take(200), "mimeType" to mime, "text" to text, "createdAt" to System.currentTimeMillis())))
        if (base64.length <= 940_000) await(kb.document("settings").collection("blobs").document(ref.id).set(mapOf("data" to base64, "mimeType" to mime, "name" to name.take(200))))
        return compileKnowledge().put("id", ref.id).put("fileChars", text.length)
    }
    fun removeFile(id: String): JSONObject {
        await(kb.document("settings").collection("files").document(id).delete())
        runCatching { await(kb.document("settings").collection("blobs").document(id).delete()) }
        return compileKnowledge()
    }

    // ---------- Chat history shared by the assistant, reports and digests ----------
    private val chat get() = col("assistant").document("chat")
    fun history(): JSONArray = JSONArray((await(chat.get()).get("messages") as? List<*>)?.map { JSONObject(it as Map<*, *>) } ?: emptyList<JSONObject>())
    private fun addToChat(role: String, text: String) {
        val list = (await(chat.get()).get("messages") as? List<*>)?.toMutableList() ?: mutableListOf()
        list += mapOf("role" to role, "text" to text, "at" to System.currentTimeMillis())
        await(chat.set(mapOf("messages" to list.takeLast(60), "updatedAt" to System.currentTimeMillis())))
    }
    fun clearChat() { await(chat.delete()) }

    // ---------- Batch reports ----------
    private val finished = setOf("completed", "failed", "not_connected", "busy", "missed", "rejected", "interrupted")
    /** Returns the report the first time every call of the batch has ended and been summarised, else null. */
    fun batchReport(batchId: String): Pair<String, String>? {
        val ref = col("reports").document(batchId.replace(Regex("[^\\w-]"), "").take(80).ifBlank { "none" })
        if (await(ref.get()).exists()) return null
        val cmds = await(col("commands").whereEqualTo("batchId", batchId).get()).documents
        if (cmds.isEmpty()) return null
        val rows = mutableListOf<String>()
        for (c in cmds) {
            if (c.getString("status") in setOf("pending", "claimed")) return null
            val call = c.getString("callId")?.takeIf { it.isNotBlank() }?.let { await(col("calls").document(it).get()) }
            if (call != null && (call.getString("status") !in finished || call.getString("summaryStatus") == "pending")) return null
            val who = c.getString("to").let { n -> Caller.name(context, n)?.let { "$it (${Caller.pretty(n)})" } ?: Caller.pretty(n) }
            rows += "- $who: " + if (call != null) "${call.getString("status")}, ${call.getLong("durationSeconds") ?: 0}s. ${call.getString("summary") ?: call.getString("error") ?: "No summary."}"
                else "not called (${c.getString("error") ?: c.getString("status")})"
        }
        val request = cmds[0].getString("request") ?: cmds[0].getString("mission") ?: ""
        val source = cmds[0].getString("source") ?: ""
        val report = ask("Write a short report for the owner about a batch of phone calls DialSonic made for them. Their request: \"${request.take(1000)}\".\n" +
            "Start with the answer in one line. Then compare what each person or shop said (prices in ₹, availability, delivery, conditions, offers), name the best option and the next step. Call people by name when known, numbers as 10 digits. Plain text, no markdown, at most 8 short lines, easy to read aloud. Results:\n" +
            rows.joinToString("\n").take(30000))
        // A transaction makes sure only one finishing call reports the batch.
        val first = await(base.firestore.runTransaction { tx ->
            if (tx.get(ref).exists()) false else { tx.set(ref, mapOf("text" to report, "batchId" to batchId, "source" to source, "request" to request, "createdAt" to System.currentTimeMillis())); true }
        })
        if (!first) return null
        addToChat("model", "Report: ${request.take(120)}\n\n$report")
        return Pair(report, source)
    }

    // ---------- Ask DialSonic (text assistant) ----------
    private val assistantTools: JSONArray get() = JSONArray(ownerOnly + listOf(
        decl("recent_calls", "List the latest calls with outcome and summary.", mapOf("limit" to prop("NUMBER", "1-20, default 8"))),
        decl("save_note", "Remember something for the owner across conversations.", mapOf("note" to prop("STRING", "The fact to keep")), listOf("note")),
        decl("read_notes", "Read everything saved with save_note."),
        decl("run_on_phone", "Run a shell command on this phone (ADB shell) or in Termux. Only works when Phone control is on. Returns a command id; read the result with command_output.",
            mapOf("command" to prop("STRING", "The command line"), "termux" to prop("BOOLEAN", "Run in Termux")), listOf("command")),
        decl("command_output", "Status and output of a command started with run_on_phone.", mapOf("id" to prop("STRING", "Command id")), listOf("id")),
    ))
    private val system = """You are DialSonic, the owner's personal agent running on their Android phone with its SIM card.
You can find businesses on Google Maps, make phone calls through the SIM (queue_calls now, schedule_call later) where a voice AI talks for the owner, read call outcomes, search the web, keep notes and run commands on the phone when Phone control is on.
Do things rather than describe them. For jobs like "get the rate for a Hyundai Creta 2015 front bumper in Chennai and negotiate": find_businesses (and a second search if few results), pick the 3-6 most relevant, then queue_calls with a complete mission and goal = the owner's words. Tell the owner how many calls started; DialSonic calls them back with a report when all are done.
Never make calls the owner didn't ask for. Confirm before more than 10 calls. Keep replies short; use ₹ and Indian context; numbers default to +91."""

    private fun assistantTool(name: String, args: JSONObject, ctx: Ctx): JSONObject = runCatching {
        when (name) {
            "recent_calls" -> JSONObject().put("calls", JSONArray(await(col("calls").orderBy("createdAt", Query.Direction.DESCENDING).limit(args.optInt("limit", 8).coerceIn(1, 20).toLong()).get())
                .documents.map { JSONObject().put("number", it.getString("to")).put("direction", it.getString("direction")).put("status", it.getString("status"))
                    .put("seconds", it.getLong("durationSeconds") ?: 0).put("summary", it.getString("summary") ?: it.getString("error") ?: "") }))
            "save_note" -> {
                val ref = col("assistant").document("notes"); val old = await(ref.get()).getString("text") ?: ""
                await(ref.set(mapOf("text" to "$old\n- ${args.optString("note").take(500)}".trim().takeLast(20000), "updatedAt" to System.currentTimeMillis())))
                JSONObject().put("saved", true)
            }
            "read_notes" -> JSONObject().put("notes", await(col("assistant").document("notes").get()).getString("text") ?: "No notes yet.")
            "run_on_phone" -> {
                val now = System.currentTimeMillis()
                val id = await(col("commands").add(mapOf("deviceId" to ctx.deviceId, "type" to if (args.optBoolean("termux")) "termux" else "shell",
                    "command" to args.optString("command").take(4000), "status" to "pending", "createdAt" to now, "expiresAt" to now + 15 * 60_000, "source" to "assistant"))).id
                JSONObject().put("id", id).put("note", "Queued; read the result with command_output in a few seconds.")
            }
            "command_output" -> await(col("commands").document(args.optString("id")).get()).let { d ->
                if (!d.exists()) JSONObject().put("error", "No such command") else JSONObject().put("status", d.getString("status")).put("output", d.getString("output")).put("error", d.getString("error"))
            }
            else -> runSkill(name, args, ctx.copy(owner = true, source = "assistant"))
        }
    }.getOrElse { JSONObject().put("error", it.message ?: "Tool failed") }

    fun assistant(said: String, deviceId: String, location: String): JSONObject {
        val past = history()
        val contents = JSONArray()
        for (i in maxOf(0, past.length() - 24) until past.length()) { val m = past.getJSONObject(i); contents.put(JSONObject().put("role", m.optString("role")).put("parts", JSONArray().put(JSONObject().put("text", m.optString("text"))))) }
        contents.put(JSONObject().put("role", "user").put("parts", JSONArray().put(JSONObject().put("text", said.take(24000)))))
        addToChat("user", said.take(4000))
        val used = JSONArray(); var reply = ""
        val ctx = Ctx(deviceId, "", true, location, "assistant")
        for (step in 0 until 8) {
            val content = generate(JSONObject().put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", system))))
                .put("contents", contents).put("tools", JSONArray().put(JSONObject().put("functionDeclarations", assistantTools))))
            contents.put(content) // parts kept as returned (thought signatures)
            val parts = content.optJSONArray("parts") ?: JSONArray()
            val calls = (0 until parts.length()).map { parts.getJSONObject(it) }.filter { it.has("functionCall") }
            if (calls.isEmpty()) { reply = text(content); break }
            val responses = JSONArray()
            for (p in calls) {
                val fc = p.getJSONObject("functionCall"); val name = fc.optString("name"); used.put(name)
                responses.put(JSONObject().put("functionResponse", JSONObject().put("name", name).put("response", assistantTool(name, fc.optJSONObject("args") ?: JSONObject(), ctx))))
            }
            contents.put(JSONObject().put("role", "user").put("parts", responses))
        }
        addToChat("model", reply.ifBlank { "Done." })
        return JSONObject().put("messages", history()).put("used", used)
    }

    // ---------- Chores (spend cap, follow-ups, evening digest, knowledge recompiles) ----------
    private fun ist(): Calendar = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"))
    private fun today() = ist().let { "%04d-%02d-%02d".format(it.get(Calendar.YEAR), it.get(Calendar.MONTH) + 1, it.get(Calendar.DAY_OF_MONTH)) }
    private fun startOfDay() = ist().apply { set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
    private fun rupees(seconds: Long) = seconds / 60.0 * cfg().optDouble("rupeesPerMinute", 1.31)

    /** One pass; returns true when the spend cap says the agent should pause now. */
    private fun syncPersonalReplies(deviceId: String) {
        val prefs = context.getSharedPreferences("sms-replies", android.content.Context.MODE_PRIVATE)
        val key = base.path + "/" + deviceId
        if (!prefs.contains(key)) { prefs.edit().putLong(key,System.currentTimeMillis()).apply(); return }
        val after = prefs.getLong(key,System.currentTimeMillis())
        val inbox = android.provider.Telephony.Sms.Inbox.CONTENT_URI
        context.contentResolver.query(inbox,arrayOf("_id","address","body","date"),"date >= ?",arrayOf(after.toString()),"date ASC")?.use { rows ->
            var newest = after - 1
            while (rows.moveToNext()) {
                newest = maxOf(newest,rows.getLong(3))
                val address = rows.getString(1) ?: continue
                if (!address.matches(Regex("[+0-9 ()-]+"))) continue
                val number = e164(address) ?: continue
                val body = rows.getString(2)?.trim().orEmpty()
                if (body.isEmpty() || Regex("(?i)otp|one.time|passcode|verification|security code|do not share|do not disclose|unsubscribe|promotional|^[0-9 -]{4,10}$").containsMatchIn(body)) continue
                val lookup = android.net.Uri.withAppendedPath(android.provider.ContactsContract.PhoneLookup.CONTENT_FILTER_URI, android.net.Uri.encode(number))
                val known = context.contentResolver.query(lookup,arrayOf("_id"),null,null,null)?.use { it.moveToFirst() } == true
                if (!known && await(col("calls").whereEqualTo("to",number).whereEqualTo("direction","sms").limit(1).get()).isEmpty) continue
                await(col("smsReplies").document(deviceId + "-" + rows.getLong(0)).set(mapOf("sender" to number,"body" to body,"createdAt" to rows.getLong(3))))
            }
            prefs.edit().putLong(key,newest + 1).apply()
        }
    }

    fun chores(deviceId: String): Boolean {
        runCatching { syncPersonalReplies(deviceId) }
        val f = features()
        val calls = await(col("calls").whereGreaterThanOrEqualTo("createdAt", startOfDay()).get()).documents
        val compiled = await(kb.document("compiled").get()).getLong("updatedAt") ?: 0
        val kbEdited = await(kb.document("settings").get()).getLong("updatedAt") ?: 0
        if (maxOf(f.updatedAt, kbEdited) > compiled) compileKnowledge()

        val spent = calls.sumOf { rupees(it.getLong("durationSeconds") ?: 0) }
        var pause = false
        if (f.spendCap > 0 && spent >= f.spendCap && f.pausedOn != today()) {
            await(col("settings").document("features").set(mapOf("pausedOn" to today()), SetOptions.merge()))
            addToChat("model", "Paused: today's AI spend reached ₹%.0f (cap ₹%d). Start the agent on the phone to resume.".format(spent, f.spendCap))
            pause = true
        }
        val missed = calls.filter { c ->
            c.getString("direction") == "inbound" && c.getBoolean("ownerCall") != true && !c.getString("to").isNullOrBlank() && c.getString("to") != "Unknown" &&
                (c.getString("status") in setOf("missed", "rejected", "not_connected") || (c.getString("status") == "completed" && (c.getLong("durationSeconds") ?: 0) < 15))
        }
        if (f.followUp == "call") for (c in missed) {
            if (c.get("followedUp") != null) continue
            val later = calls.any { o -> o.getString("direction") == "outbound" && o.getString("to") == c.getString("to") && (o.getLong("createdAt") ?: 0) > (c.getLong("createdAt") ?: 0) }
            if (!later) command(deviceId, c.getString("to")!!, "Call back this person: they called earlier but the call was missed or cut short. Apologise briefly, introduce yourself as the owner's assistant and ask how you can help. Follow the knowledge base.", mapOf("source" to "follow-up"))
            await(c.reference.set(mapOf("followedUp" to System.currentTimeMillis()), SetOptions.merge()))
        }
        if (f.followUp != "off" && ist().get(Calendar.HOUR_OF_DAY) >= 21) {
            val ref = col("reports").document("digest-${today()}")
            if (!await(ref.get()).exists()) {
                val lines = mutableListOf("Today: ${calls.size} calls (${calls.count { it.getString("direction") == "inbound" }} incoming, ${calls.count { it.getString("direction") == "outbound" }} outgoing), about ₹%.0f of AI.".format(spent))
                lines += if (missed.isEmpty()) "No missed callers." else "Missed or cut short (${missed.size}): " + missed.mapNotNull { it.getString("to") }.distinct().joinToString(", ")
                calls.filter { it.getString("direction") == "inbound" && !it.getString("summary").isNullOrBlank() }.take(6).forEach { lines += "• ${it.getString("to")}: ${it.getString("summary")!!.lineSequence().first().take(160)}" }
                await(ref.set(mapOf("text" to lines.joinToString("\n"), "kind" to "digest", "createdAt" to System.currentTimeMillis())))
                addToChat("model", "Daily digest\n\n" + lines.joinToString("\n"))
            }
        }
        return pause
    }
}
