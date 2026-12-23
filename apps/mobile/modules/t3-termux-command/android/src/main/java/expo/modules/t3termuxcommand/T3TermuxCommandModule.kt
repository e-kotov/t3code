package expo.modules.t3termuxcommand

import android.content.pm.PackageManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class T3TermuxCommandModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("T3TermuxCommand")
    Function("utilitiesSnapshot") { DeviceUtilities.snapshot(appContext.reactContext ?: error("The app is not ready.")) }
    Function("utilitiesImport") { DeviceUtilities.importConfig(appContext.reactContext ?: error("The app is not ready.")) }
    Function("utilitiesCheck") { serviceId: String, revision: Int -> DeviceUtilities.check(appContext.reactContext ?: error("The app is not ready."), serviceId, revision) }
    Function("utilitiesAction") { serviceId: String, actionId: String, revision: Int -> DeviceUtilities.action(appContext.reactContext ?: error("The app is not ready."), serviceId, actionId, revision) }
    Function("getState") {
      val context = appContext.reactContext ?: error("The app is not ready.")
      val installed = try { context.packageManager.getPackageInfo("com.termux", 0); true } catch (_: PackageManager.NameNotFoundException) { false }
      JSONObject().put("installed", installed)
        .put("permissionGranted", context.checkSelfPermission(PERMISSION) == PackageManager.PERMISSION_GRANTED)
        .put("commands", TermuxCommands.document(context).getJSONArray("commands"))
        .put("runs", TermuxCommands.runs(context)).toString()
    }
    Function("save") { raw: String -> TermuxCommands.save(appContext.reactContext ?: error("The app is not ready."), raw) }
    Function("run") { commandId: String -> TermuxCommands.start(appContext.reactContext ?: error("The app is not ready."), commandId).toString() }
    Function("testConnection") { TermuxCommands.start(appContext.reactContext ?: error("The app is not ready."), PROBE).toString() }
    Function("clearWaiting") { runId: String -> TermuxCommands.clearWaiting(appContext.reactContext ?: error("The app is not ready."), runId) }
  }
}
