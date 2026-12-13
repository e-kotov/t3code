import { Android, type HybridObject } from "nitro-core";

export * from "#nitro/T3Device";

export interface TailnetConfig {
  readonly enabled: boolean;
  /** One of BuiltInTailnetPosition from client-runtime. */
  readonly position: string;
  /** Last known sign-in state, so connection attempts skip a node that needs a login. */
  readonly signedIn: boolean;
  readonly idleTimeoutSeconds: number;
}

export interface PhoneShareState {
  readonly enabled: boolean;
  readonly status: string;
}

/**
 * The fork's Android device integration, sharing its Kotlin with apps/mobile's t3-tailnet and
 * t3-termux-command modules: built-in Tailscale, sharing the phone's Termux T3 server on the
 * tailnet, and Termux commands and utilities. Tailnet calls resolve the engine's JSON reply,
 * `{"ok":…}`; Termux reads return the same JSON documents as apps/mobile's module. Android only.
 */
@Android({ language: "kotlin", implementation: { className: "HybridT3Device" } })
export declare class T3Device extends HybridObject {
  public constructor();

  /** Whether libt3tailnet.so is part of this build. */
  tailnetAvailable(): boolean;
  tailnetConfig(): TailnetConfig;
  setTailnetConfig(enabled: boolean, position: string): void;
  tailnetStart(idleTimeoutSeconds: number): Promise<string>;
  /** Also turns phone sharing off. */
  tailnetStop(): Promise<string>;
  /** Also turns phone sharing off. */
  tailnetLogout(): Promise<string>;
  tailnetStatus(): Promise<string>;
  tailnetWaitReady(timeoutMs: number): Promise<string>;
  /** Forwards a loopback port to the tailnet `host:port`. */
  tailnetForward(target: string): Promise<string>;
  tailnetLogs(): Promise<string>;

  phoneShareState(): PhoneShareState;
  /** Starts or stops the foreground service that shares the phone's T3 server. */
  setPhoneShareEnabled(enabled: boolean): void;

  /** `{installed, permissionGranted, commands, runs}`. */
  termuxState(): string;
  saveTermuxCommands(document: string): void;
  runTermuxCommand(commandId: string): string;
  testTermuxConnection(): string;
  clearTermuxWaiting(runId: string): void;
  /**
   * Asks for Termux's RUN_COMMAND permission. Resolves `granted`, `denied`, or `never_ask_again`
   * when Android no longer shows the prompt, like React Native's PermissionsAndroid.
   */
  requestTermuxPermission(): Promise<string>;

  utilitiesSnapshot(): string;
  importUtilities(): void;
  checkUtility(serviceId: string, revision: number): void;
  runUtilityAction(serviceId: string, actionId: string, revision: number): void;
}
