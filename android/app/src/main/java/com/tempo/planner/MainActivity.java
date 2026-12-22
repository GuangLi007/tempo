package com.tempo.planner;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TempoNotificationsPlugin.class);
        super.onCreate(savedInstanceState);
        NotificationHelper.ensureChannels(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        NotificationHelper.updateCurrent(this);
    }
}
