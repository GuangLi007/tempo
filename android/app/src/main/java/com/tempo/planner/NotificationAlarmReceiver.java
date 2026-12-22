package com.tempo.planner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Receives deadline and refresh alarms while the app is in the background. */
public class NotificationAlarmReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        NotificationHelper.handleAlarm(context, intent);
    }
}
