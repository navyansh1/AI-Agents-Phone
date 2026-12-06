package expo.modules.phoneagent

import android.content.Context
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.Timestamp
import com.google.android.gms.tasks.Task
import com.google.firebase.auth.EmailAuthProvider
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.FirebaseAuthWeakPasswordException
import com.google.firebase.auth.FirebaseUser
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

    /**
     * The saved account: the signed-in user if it matches the config, else email sign-in, else (guest mode)
     * Firebase Anonymous Auth. Guests keep their uid until they make an account with [signUp].
     */
    fun signInTask(auth: FirebaseAuth, cfg: JSONObject): Task<FirebaseUser> {
        val email = cfg.optString("email"); val password = cfg.optString("password")
        val current = auth.currentUser
        if (current != null && (if (email.isBlank()) current.isAnonymous && cfg.optBoolean("anonymous") else current.email.equals(email, true)))
            return Tasks.forResult(current)
        if (email.isNotBlank() && password.isNotBlank()) return auth.signInWithEmailAndPassword(email, password).continueWith { it.result!!.user!! }
        if (email.isBlank() && cfg.optBoolean("anonymous")) return auth.signInAnonymously().continueWith { it.result!!.user!! }
        return Tasks.forException(IllegalStateException("Sign in first"))
    }

    fun base(c: Context): com.google.firebase.firestore.DocumentReference {
        val a = app(c)
        val user = Tasks.await(signInTask(FirebaseAuth.getInstance(a), Store.config(c)), 30, TimeUnit.SECONDS)
        return FirebaseFirestore.getInstance(a).collection("users").document(user.uid)
    }

    fun signOut(c: Context) { runCatching { FirebaseAuth.getInstance(app(c)).signOut() } }

    /** Who is signed in: {signedIn, anonymous, email}. */
    fun account(c: Context): String {
        val user = runCatching { FirebaseAuth.getInstance(app(c)).currentUser }.getOrNull()
        val cfg = Store.config(c)
        val signedIn = user != null || cfg.optString("password").isNotBlank() || cfg.optBoolean("anonymous")
        return JSONObject().put("signedIn", signedIn).put("anonymous", user?.isAnonymous ?: cfg.optBoolean("anonymous"))
            .put("email", user?.email ?: cfg.optString("email")).toString()
    }

    private fun friendly(e: Throwable): Nothing {
        val cause = (e as? java.util.concurrent.ExecutionException)?.cause ?: e
        val code = (cause as? FirebaseAuthException)?.errorCode ?: ""
        error(when {
            cause is FirebaseAuthUserCollisionException || code == "ERROR_EMAIL_ALREADY_IN_USE" || code == "ERROR_CREDENTIAL_ALREADY_IN_USE" ->
                "That email already has an account. Sign in instead."
            cause is FirebaseAuthWeakPasswordException -> "Use a password with at least 6 characters."
            cause is FirebaseAuthInvalidCredentialsException && code == "ERROR_INVALID_EMAIL" -> "That email doesn't look right."
            cause is FirebaseAuthInvalidCredentialsException || cause is FirebaseAuthInvalidUserException -> "Wrong email or password."
            cause is com.google.firebase.FirebaseNetworkException -> "No internet. Try again."
            cause is com.google.firebase.FirebaseTooManyRequestsException -> "Too many tries. Wait a minute."
            else -> cause.message ?: "Sign-in failed"
        })
    }

    /** Saves the login and, when the account changed, stops the agent so it reconnects as the new user. */
    private fun remember(c: Context, before: String?, user: FirebaseUser, email: String?, password: String?) {
        val cfg = Store.config(c)
        if (email == null) { cfg.remove("email"); cfg.remove("password"); cfg.put("anonymous", true) }
        else { cfg.put("email", email); cfg.put("password", password); cfg.remove("anonymous") }
        Store.save(c, cfg.toString())
        AgentService.instance?.reloadConfig()
        if (before != null && before != user.uid) { Store.enabled(c, false); c.stopService(android.content.Intent(c, AgentService::class.java)) }
    }

    fun signIn(c: Context, email: String, password: String): String {
        val auth = FirebaseAuth.getInstance(app(c)); val before = auth.currentUser?.uid
        val user = try { Tasks.await(auth.signInWithEmailAndPassword(email.trim(), password), 30, TimeUnit.SECONDS).user!! } catch (e: Exception) { friendly(e) }
        remember(c, before, user, email.trim(), password)
        return account(c)
    }

    /** New account. A guest is upgraded in place (same uid), so calls, knowledge and settings carry over. */
    fun signUp(c: Context, email: String, password: String): String {
        val auth = FirebaseAuth.getInstance(app(c)); val current = auth.currentUser; val before = current?.uid
        val user = try {
            if (current?.isAnonymous == true) Tasks.await(current.linkWithCredential(EmailAuthProvider.getCredential(email.trim(), password)), 30, TimeUnit.SECONDS).user!!
            else Tasks.await(auth.createUserWithEmailAndPassword(email.trim(), password), 30, TimeUnit.SECONDS).user!!
        } catch (e: Exception) { friendly(e) }
        // Fresh token so security rules see the password provider straight away.
        runCatching { Tasks.await(user.getIdToken(true), 30, TimeUnit.SECONDS) }
        remember(c, before, user, email.trim(), password)
        return account(c)
    }

    fun signInAnonymously(c: Context): String {
        val auth = FirebaseAuth.getInstance(app(c)); val current = auth.currentUser; val before = current?.uid
        val user = if (current?.isAnonymous == true) current
            else try { auth.signOut(); Tasks.await(auth.signInAnonymously(), 30, TimeUnit.SECONDS).user!! } catch (e: Exception) { friendly(e) }
        remember(c, before, user, null, null)
        return account(c)
    }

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
