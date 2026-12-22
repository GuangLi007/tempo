package com.tempo.planner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restores the alarms after a reboot or an app update, since Android drops all
 * pending alarms when the process is killed. Also re-schedules the reminders as
 * exact alarms once the user grants the exact-alarm permission.
 */
public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action) ||
            Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action) ||
            "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED".equals(action)
        ) {
            NotificationHelper.ensureChannels(context);
            NotificationHelper.rescheduleAll(context);
            NotificationHelper.updateCurrent(context);
        }
    }
}
