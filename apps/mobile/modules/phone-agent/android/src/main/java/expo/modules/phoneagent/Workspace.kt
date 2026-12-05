package expo.modules.phoneagent

import android.content.Context
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/**
 * Generic, owner-scoped workspace access for the app's own screens. Paths are relative to
 * users/{uid}, so the native dashboard (and future screens shipped by OTA) never needs new
 * native code. Blocking; call from Expo AsyncFunctions, which run off the main thread.
 */
object Workspace {
    private fun app(c: Context): FirebaseApp {
        FirebaseApp.getApps(c).firstOrNull { it.name == "linekeeper" }?.let { return it }
        val f = Store.config(c).optJSONObject("firebase") ?: error("Save your workspace first")
        return FirebaseApp.initializeApp(c, FirebaseOptions.Builder().setApiKey(f.getString("apiKey"))
            .setProjectId(f.getString("projectId")).setApplicationId(f.getString("appId")).build(), "linekeeper")
    }

    fun base(c: Context): com.google.firebase.firestore.DocumentReference {
        val a = app(c)
        val auth = FirebaseAuth.getInstance(a)
        val user = auth.currentUser ?: run {
            val cfg = Store.config(c)
            Tasks.await(auth.signInWithEmailAndPassword(cfg.getString("email"), cfg.getString("password")), 30, TimeUnit.SECONDS).user
        } ?: error("Workspace sign-in failed")
        return FirebaseFirestore.getInstance(a).collection("users").document(user.uid)
    }

    fun signOut(c: Context) { runCatching { FirebaseAuth.getInstance(app(c)).signOut() } }

    /** Firebase ID token so app screens (shipped by OTA) can call the DialSonic server, e.g. knowledge uploads. */
    fun idToken(c: Context): String {
        base(c)
        val user = FirebaseAuth.getInstance(app(c)).currentUser ?: error("Not signed in")
        return Tasks.await(user.getIdToken(false), 30, TimeUnit.SECONDS).token ?: error("No token")
    }

    private fun clean(path: String): String {
        require(path.matches(Regex("[\\w-]+(/[\\w-]+)*"))) { "Invalid workspace path" }
        return path
    }

    private fun json(value: Any?): Any? = when (value) {
        null -> JSONObject.NULL
        is Timestamp -> value.toDate().time
        is Map<*, *> -> JSONObject().also { o -> value.forEach { (k, v) -> o.put(k.toString(), json(v)) } }
        is List<*> -> JSONArray().also { a -> value.forEach { a.put(json(it)) } }
        else -> value
    }

    private fun doc(d: DocumentSnapshot) = (json(d.data ?: emptyMap<String, Any>()) as JSONObject).put("id", d.id)

    fun query(c: Context, path: String, orderBy: String?, descending: Boolean, limit: Int, field: String?, value: String?): String {
        var q: Query = base(c).collection(clean(path))
        if (!field.isNullOrEmpty() && value != null) q = q.whereEqualTo(field, value)
        if (!orderBy.isNullOrEmpty()) q = q.orderBy(orderBy, if (descending) Query.Direction.DESCENDING else Query.Direction.ASCENDING)
        val snap = Tasks.await(q.limit(limit.coerceIn(1, 500).toLong()).get(), 30, TimeUnit.SECONDS)
        return JSONArray().also { a -> snap.documents.forEach { a.put(doc(it)) } }.toString()
    }

    fun get(c: Context, path: String): String {
        val d = Tasks.await(base(c).collection(clean(path).substringBeforeLast('/')).document(path.substringAfterLast('/')).get(), 30, TimeUnit.SECONDS)
        return if (d.exists()) doc(d).toString() else "null"
    }

    private fun map(json: String): Map<String, Any?> {
        fun conv(v: Any?): Any? = when (v) {
            is JSONObject -> v.keys().asSequence().associateWith { conv(v.get(it)) }
            is JSONArray -> (0 until v.length()).map { conv(v.get(it)) }
            JSONObject.NULL -> null
            else -> v
        }
        @Suppress("UNCHECKED_CAST") return conv(JSONObject(json)) as Map<String, Any?>
    }

    fun add(c: Context, path: String, json: String): String =
        Tasks.await(base(c).collection(clean(path)).add(map(json)), 30, TimeUnit.SECONDS).id

    fun update(c: Context, path: String, json: String) {
        Tasks.await(base(c).collection(clean(path).substringBeforeLast('/')).document(path.substringAfterLast('/')).set(map(json), SetOptions.merge()), 30, TimeUnit.SECONDS)
    }

    fun delete(c: Context, path: String) {
        Tasks.await(base(c).collection(clean(path).substringBeforeLast('/')).document(path.substringAfterLast('/')).delete(), 30, TimeUnit.SECONDS)
    }

    /** The on-phone "server" (assistant, knowledge base) for app screens. */
    fun brain(c: Context) = OnPhone(c, base(c), { Store.config(c) }) { to, text -> Sms.send(c, to, text) }
}
