package com.margelo.nitro.app.t3device

import com.margelo.nitroui.runtime.NitroActivity
import com.margelo.nitroui.runtime.NitroActivityInitializer
import expo.modules.t3tailnet.TailnetEngine

/**
 * Starts the embedded node's background stop and restores phone sharing on launch, before
 * JavaScript asks for anything, like the Expo module's OnCreate.
 */
object T3DeviceLifecycle : NitroActivityInitializer {
  override fun onCreate(activity: NitroActivity) {
    TailnetEngine.watchLifecycle(activity)
  }
}
