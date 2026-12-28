import { DEFAULT_READ_ALOUD_SETTINGS } from "@t3tools/contracts/readAloud";
import { expect, it, vi } from "vite-plus/test";
import { readAloudController } from "./readAloud";

const settings = { ...DEFAULT_READ_ALOUD_SETTINGS, provider: "system" as const };

it("resumes Linux Chromium speech at the last word despite late cancellation events", async () => {
  using _agent = vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Linux Chrome/131.0");
  const utterances: SpeechSynthesisUtterance[] = [];
  using _voices = vi.spyOn(speechSynthesis, "getVoices").mockReturnValue([]);
  using _speak = vi.spyOn(speechSynthesis, "speak").mockImplementation((utterance) => {
    utterances.push(utterance);
  });
  using cancel = vi.spyOn(speechSynthesis, "cancel").mockImplementation(() => {});
  using pause = vi.spyOn(speechSynthesis, "pause").mockImplementation(() => {});
  using _resume = vi.spyOn(speechSynthesis, "resume").mockImplementation(() => {});
  const reading = readAloudController.start("linux-speech", "Alpha beta gamma.", settings);
  try {
    await vi.waitFor(() => expect(readAloudController.getSnapshot().status).toBe("playing"));
    const first = utterances[0]!;
    first.dispatchEvent(
      new SpeechSynthesisEvent("boundary", { utterance: first, charIndex: 6, name: "word" }),
    );
    const before = cancel.mock.calls.length;
    readAloudController.pause();
    expect(cancel).toHaveBeenCalledTimes(before + 1);
    expect(pause).not.toHaveBeenCalled();
    first.dispatchEvent(new Event("error"));
    first.dispatchEvent(new Event("end"));
    await readAloudController.resume();
    expect(readAloudController.getSnapshot().status).toBe("playing");
    expect(utterances.at(-1)?.text).toBe("beta gamma.");
    readAloudController.pause();
    await readAloudController.resume();
    expect(utterances.at(-1)?.text).toBe("beta gamma.");
  } finally {
    readAloudController.stop();
    await reading;
  }
  expect(readAloudController.getSnapshot().status).toBe("idle");
});

it.each(["Linux Android Chrome/131.0", "Macintosh Chrome/131.0", "Linux Firefox/131.0"])(
  "keeps native pause and resume on %s",
  async (userAgent) => {
    using _agent = vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
    using _voices = vi.spyOn(speechSynthesis, "getVoices").mockReturnValue([]);
    using speak = vi.spyOn(speechSynthesis, "speak").mockImplementation(() => {});
    using cancel = vi.spyOn(speechSynthesis, "cancel").mockImplementation(() => {});
    using pause = vi.spyOn(speechSynthesis, "pause").mockImplementation(() => {});
    using _resume = vi.spyOn(speechSynthesis, "resume").mockImplementation(() => {});
    const reading = readAloudController.start("native-speech", "Alpha beta gamma.", settings);
    try {
      await vi.waitFor(() => expect(readAloudController.getSnapshot().status).toBe("playing"));
      const before = cancel.mock.calls.length;
      readAloudController.pause();
      expect(pause).toHaveBeenCalledTimes(1);
      expect(cancel).toHaveBeenCalledTimes(before);
      await readAloudController.resume();
      expect(speak).toHaveBeenCalledTimes(1);
      expect(readAloudController.getSnapshot().status).toBe("playing");
    } finally {
      readAloudController.stop();
      await reading;
    }
  },
);
