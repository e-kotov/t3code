package com.margelo.nitro.app.t3device

import android.content.Context
import android.content.pm.PackageManager
import android.os.Handler
import android.os.Looper
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.contract.ActivityResultContracts
import com.margelo.nitro.core.Promise
import com.margelo.nitro.renderer.AndroidHost
import expo.modules.t3tailnet.PhoneShareService
import expo.modules.t3tailnet.TailnetEngine
import expo.modules.t3tailnet.TailnetNative
import expo.modules.t3termuxcommand.DeviceUtilities
import expo.modules.t3termuxcommand.PERMISSION
import expo.modules.t3termuxcommand.PROBE
import expo.modules.t3termuxcommand.TermuxCommands
import java.util.concurrent.atomic.AtomicInteger
import org.json.JSONObject

/** apps/mobile's T3Tailnet and T3TermuxCommand modules over the same Kotlin, without Expo. */
class HybridT3Device : HybridT3DeviceSpec() {
  private val main = Handler(Looper.getMainLooper())

  private fun context(): Context = AndroidHost.context.applicationContext

  /** Runs blocking engine work off the JS thread; a failure becomes the engine's error reply. */
  private fun engine(work: () -> String): Promise<String> {
    val promise = Promise<String>()
    TailnetEngine.async({
      try {
        work()
      } catch (error: Exception) {
        JSONObject().put("ok", false).put("error", error.message ?: "Built-in Tailscale failed").toString()
      }
    }) { promise.resolve(it) }
    return promise
  }

  override fun tailnetAvailable(): Boolean = TailnetNative.available

  override fun tailnetConfig(): TailnetConfig {
    val context = context()
    return TailnetConfig(
      enabled = TailnetEngine.isEnabled(context),
      position = TailnetEngine.position(context),
      signedIn = TailnetEngine.isSignedIn(context),
      idleTimeoutSeconds = PhoneShareService.IDLE_SECONDS.toDouble(),
    )
  }

  override fun setTailnetConfig(enabled: Boolean, position: String) {
    TailnetEngine.setConfig(context(), enabled, position)
  }

  override fun tailnetStart(idleTimeoutSeconds: Double): Promise<String> {
    val context = context()
    return engine { TailnetEngine.start(context, idleTimeoutSeconds.toInt()) }
  }

  override fun tailnetStop(): Promise<String> {
    val context = context()
    PhoneShareService.setEnabled(context, false)
    return engine { TailnetEngine.stop(context) }
  }

  override fun tailnetLogout(): Promise<String> {
    val context = context()
    PhoneShareService.setEnabled(context, false)
    return engine { TailnetEngine.logout(context) }
  }

  override fun tailnetStatus(): Promise<String> = engine { TailnetEngine.call("status") }

  override fun tailnetWaitReady(timeoutMs: Double): Promise<String> =
    engine { TailnetEngine.call("waitReady", JSONObject().put("timeoutMs", timeoutMs.toInt())) }

  override fun tailnetForward(target: String): Promise<String> =
    engine { TailnetEngine.call("forward", JSONObject().put("target", target)) }

  override fun tailnetLogs(): Promise<String> = engine { TailnetEngine.call("logs") }

  override fun phoneShareState(): PhoneShareState {
    val context = context()
    return PhoneShareState(enabled = PhoneShareService.isEnabled(context), status = PhoneShareService.status(context))
  }

  override fun setPhoneShareEnabled(enabled: Boolean) {
    PhoneShareService.setEnabled(context(), enabled)
  }

  override fun termuxState(): String {
    val context = context()
    val installed = try {
      context.packageManager.getPackageInfo("com.termux", 0)
      true
    } catch (_: PackageManager.NameNotFoundException) {
      false
    }
    return JSONObject().put("installed", installed)
      .put("permissionGranted", context.checkSelfPermission(PERMISSION) == PackageManager.PERMISSION_GRANTED)
      .put("commands", TermuxCommands.document(context).getJSONArray("commands"))
      .put("runs", TermuxCommands.runs(context)).toString()
  }

  override fun saveTermuxCommands(document: String) = TermuxCommands.save(context(), document)

  override fun runTermuxCommand(commandId: String): String = TermuxCommands.start(context(), commandId).toString()

  override fun testTermuxConnection(): String = TermuxCommands.start(context(), PROBE).toString()

  override fun clearTermuxWaiting(runId: String) = TermuxCommands.clearWaiting(context(), runId)

  override fun requestTermuxPermission(): Promise<String> {
    val promise = Promise<String>()
    main.post {
      val activity = runCatching { AndroidHost.activity }.getOrNull()
      if (activity == null) {
        promise.resolve("denied")
        return@post
      }
      if (activity.checkSelfPermission(PERMISSION) == PackageManager.PERMISSION_GRANTED) {
        promise.resolve("granted")
        return@post
      }
      var launcher: ActivityResultLauncher<String>? = null
      launcher = activity.activityResultRegistry.register(
        "t3-termux-permission-${permissionSeq.incrementAndGet()}",
        ActivityResultContracts.RequestPermission(),
      ) { granted ->
        launcher?.unregister()
        promise.resolve(
          when {
            granted -> "granted"
            activity.shouldShowRequestPermissionRationale(PERMISSION) -> "denied"
            else -> "never_ask_again"
          },
        )
      }
      launcher.launch(PERMISSION)
    }
    return promise
  }

  override fun utilitiesSnapshot(): String = DeviceUtilities.snapshot(context())

  override fun importUtilities() = DeviceUtilities.importConfig(context())

  override fun checkUtility(serviceId: String, revision: Double) =
    DeviceUtilities.check(context(), serviceId, revision.toInt())

  override fun runUtilityAction(serviceId: String, actionId: String, revision: Double) =
    DeviceUtilities.action(context(), serviceId, actionId, revision.toInt())

  companion object : HybridT3DeviceSpec.Companion {
    private val permissionSeq = AtomicInteger(0)

    override fun constructor() = HybridT3Device()
  }
}
