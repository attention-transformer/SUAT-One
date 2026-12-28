package dev.suatone.daily

import android.content.res.AssetManager
import android.os.Handler
import android.os.Looper
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.net.Socket
import java.net.SocketTimeoutException
import java.net.URL
import java.security.KeyStore
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLEngine
import javax.net.ssl.SSLException
import javax.net.ssl.TrustManagerFactory
import javax.net.ssl.X509ExtendedTrustManager
import org.json.JSONObject

// The public SIAT server can omit its intermediate. Add it to the *peer's*
// chain for validation. Platform roots, validity checks, endpoint identity
// checks, and HttpsURLConnection's built-in hostname verifier stay intact.
private class CompleteChain(
    private val system: X509ExtendedTrustManager,
    private val issuer: X509Certificate
) : X509ExtendedTrustManager() {
    private fun complete(chain: Array<X509Certificate>): Array<X509Certificate> {
        if (chain.size == 1 && chain[0].issuerX500Principal == issuer.subjectX500Principal) {
            return chain + issuer
        }
        return chain
    }

    override fun checkServerTrusted(chain: Array<X509Certificate>, auth: String) =
        system.checkServerTrusted(complete(chain), auth)
    override fun checkServerTrusted(chain: Array<X509Certificate>, auth: String, socket: Socket?) =
        system.checkServerTrusted(complete(chain), auth, socket)
    override fun checkServerTrusted(chain: Array<X509Certificate>, auth: String, engine: SSLEngine?) =
        system.checkServerTrusted(complete(chain), auth, engine)
    override fun checkClientTrusted(chain: Array<X509Certificate>, auth: String) =
        system.checkClientTrusted(chain, auth)
    override fun checkClientTrusted(chain: Array<X509Certificate>, auth: String, socket: Socket?) =
        system.checkClientTrusted(chain, auth, socket)
    override fun checkClientTrusted(chain: Array<X509Certificate>, auth: String, engine: SSLEngine?) =
        system.checkClientTrusted(chain, auth, engine)
    override fun getAcceptedIssuers() = system.acceptedIssuers
}

internal class InstituteReader(private val assets: AssetManager) {
    private val folder = "flutter_assets/assets/campus/"
    private val entries by lazy {
        assets.open(folder + "source-list.json").bufferedReader().use { JSONObject(it.readText()) }
    }
    private val sockets by lazy {
        val issuer = assets.open(folder + "siat-issuer.cer").use {
            CertificateFactory.getInstance("X.509").generateCertificate(it) as X509Certificate
        }
        val factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
        factory.init(null as KeyStore?)
        val platform = factory.trustManagers.filterIsInstance<X509ExtendedTrustManager>().single()
        val context = SSLContext.getInstance("TLS")
        context.init(null, arrayOf(CompleteChain(platform, issuer)), null)
        context.socketFactory
    }
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    @Volatile private var pending: HttpsURLConnection? = null
    @Volatile private var generation = 0
    private var busy = false

    fun cancel() {
        generation++
        val current = pending ?: return
        Thread { runCatching { current.disconnect() } }.start()
    }

    fun close() {
        cancel()
        worker.shutdown()
    }

    fun load(key: String, result: MethodChannel.Result) {
        if (busy || worker.isShutdown) {
            result.error("limit", null, null)
            return
        }
        busy = true
        val token = generation
        worker.execute {
            val outcome = runCatching { download(key, token) }
            main.post {
                busy = false
                if (generation != token) {
                    result.error("paused", null, null)
                } else {
                    outcome.fold({ result.success(it) }, { failure ->
                        val issue = when (failure) {
                            is SSLException -> "tls"
                            is SocketTimeoutException -> "timeout"
                            is Rejected -> failure.reason
                            is IOException -> "socket"
                            else -> "unavailable"
                        }
                        result.error(issue, null, null)
                    })
                }
            }
        }
    }

    private class Rejected(val reason: String) : IOException()

    private fun download(key: String, token: Int): ByteArray {
        val raw = entries.optString(key)
        if (!raw.matches(Regex("https://www[.]siat[.]ac[.]cn/[A-Za-z0-9_/-]+/"))) {
            throw Rejected("redirect")
        }
        if (java.net.CookieHandler.getDefault() != null) throw Rejected("unavailable")
        val connection = URL(raw).openConnection() as HttpsURLConnection
        pending = connection
        try {
            connection.sslSocketFactory = sockets
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.connectTimeout = 8000
            connection.readTimeout = 10000
            connection.setRequestProperty("User-Agent", "SUAT-One/2.0 (personal campus reader)")
            connection.setRequestProperty("Accept", "text/html, application/xml, */*;q=0.4")
            if (token != generation) throw Rejected("paused")
            val status = connection.responseCode
            if (status in 300..399) throw Rejected("redirect")
            if (status == 429) throw Rejected("limit")
            if (status != 200) throw Rejected("status-$status")
            val limit = 3145728
            if (connection.contentLengthLong > limit) throw Rejected("size")
            val result = ByteArrayOutputStream()
            connection.inputStream.use { stream ->
                val buffer = ByteArray(8192)
                while (true) {
                    if (token != generation) throw Rejected("paused")
                    val n = stream.read(buffer)
                    if (n < 0) break
                    if (n + result.size() > limit) throw Rejected("size")
                    result.write(buffer, 0, n)
                }
            }
            return result.toByteArray()
        } finally {
            pending = null
            connection.disconnect()
        }
    }
}
