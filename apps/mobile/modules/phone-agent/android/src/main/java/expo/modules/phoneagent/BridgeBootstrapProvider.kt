package expo.modules.phoneagent

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import android.os.Binder
import android.os.ParcelFileDescriptor

/** Bootstrap only the bridge's random token for a computer authorized for ADB. */
class BridgeBootstrapProvider : ContentProvider() {
    override fun onCreate() = true
    override fun getType(uri: Uri) = "text/plain"
    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        // DUMP permission on the provider plus a shell UID check; no other app can enroll.
        check(Binder.getCallingUid() == 2000) { "ADB shell required" }
        require(uri.path == "/token" && mode == "r") { "Read-only bootstrap endpoint" }
        val c = requireNotNull(context)
        check(java.io.File(c.filesDir, "bridge-token").exists()) { "Save configuration in the app first" }
        val token = Store.token(c)
        val pipe = ParcelFileDescriptor.createPipe()
        Thread {
            ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]).use { it.write((token + "\n").toByteArray()) }
        }.start()
        return pipe[0]
    }
    override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null
    override fun insert(uri: Uri, values: ContentValues?): Uri? = throw UnsupportedOperationException()
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?) = throw UnsupportedOperationException()
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?) = throw UnsupportedOperationException()
}
