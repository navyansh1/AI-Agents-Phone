package expo.modules.phoneagent

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

object Store {
    private const val ALIAS = "linekeeper-config"
    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        if (!ks.containsAlias(ALIAS)) KeyGenerator.getInstance("AES", "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        }.generateKey()
        return ks.getKey(ALIAS, null) as SecretKey
    }
    fun save(context: Context, json: String) {
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
        val data = c.iv + c.doFinal(json.toByteArray())
        check(context.getSharedPreferences("agent", 0).edit().putString("config", Base64.encodeToString(data, Base64.NO_WRAP)).commit())
    }
    fun config(context: Context): JSONObject {
        val value = context.getSharedPreferences("agent", 0).getString("config", null) ?: return JSONObject()
        val data = Base64.decode(value, Base64.NO_WRAP)
        val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, data.copyOfRange(0, 12))) }
        return JSONObject(String(c.doFinal(data.copyOfRange(12, data.size))))
    }
    fun token(context: Context): String {
        val file = java.io.File(context.filesDir, "bridge-token")
        if (!file.exists()) file.writeText(java.util.UUID.randomUUID().toString() + java.util.UUID.randomUUID().toString())
        return file.readText().trim()
    }
    // Whether the owner wants the agent running; lets an incoming call restart it after a kill.
    fun enabled(context: Context) = context.getSharedPreferences("agent", 0).getBoolean("enabled", false)
    fun enabled(context: Context, value: Boolean) = context.getSharedPreferences("agent", 0).edit().putBoolean("enabled", value).apply()
    fun status(context: Context, message: String) = context.getSharedPreferences("agent", 0).edit().putString("status", message).apply()
}
