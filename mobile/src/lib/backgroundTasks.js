import * as BackgroundFetch from "expo-background-fetch";
import * as TaskManager from "expo-task-manager";
import { syncAllTelemetry } from "./healthSync";

const TELEMETRY_TASK_NAME = "jibun-background-telemetry-sync";

// Definisi task background bersifat best-effort (aman jika OS/SDK membatasi).
try {
  if (!TaskManager.isTaskDefined(TELEMETRY_TASK_NAME)) {
    TaskManager.defineTask(TELEMETRY_TASK_NAME, async () => {
      try {
        await syncAllTelemetry({ force: false });
        return BackgroundFetch.BackgroundFetchResult.NewData;
      } catch {
        return BackgroundFetch.BackgroundFetchResult.Failed;
      }
    });
  }
} catch {
  // Fallback aman jika TaskManager belum siap di lingkungan Expo Go / web
}

export async function registerBackgroundTelemetry() {
  try {
    const status = await BackgroundFetch.getStatusAsync();
    if (status !== BackgroundFetch.BackgroundFetchStatus.Available) {
      return false;
    }

    const registered = await TaskManager.isTaskRegisteredAsync(TELEMETRY_TASK_NAME);
    if (!registered) {
      await BackgroundFetch.registerTaskAsync(TELEMETRY_TASK_NAME, {
        minimumInterval: 15 * 60,
        stopOnTerminate: false,
        startOnBoot: true,
      });
    }
    return true;
  } catch {
    return false;
  }
}
