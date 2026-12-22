package com.tempo.planner;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.NotificationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Bridges the WebView task data to the native notification layer.
 * The web app only ever sends a compact task snapshot; all scheduling and
 * notification rendering stays in {@link NotificationHelper}.
 */
@CapacitorPlugin(
    name = "TempoNotifications",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class TempoNotificationsPlugin extends Plugin {

    @Override
    public void load() {
        NotificationHelper.ensureChannels(getContext());
        NotificationHelper.updateCurrent(getContext());
    }

    @Override
    protected void handleOnResume() {
        // Refresh the ongoing card when the app comes back to the foreground,
        // so a task that ended while the app was closed is up to date.
        NotificationHelper.updateCurrent(getContext());
    }

    private JSObject state() {
        JSObject result = new JSObject();
        result.put("enabled", NotificationHelper.isEnabled(getContext()));
        result.put(
            "granted",
            NotificationManagerCompat.from(getContext()).areNotificationsEnabled()
        );
        result.put("exactAlarm", NotificationHelper.canScheduleExact(getContext()));
        result.put("sdk", Build.VERSION.SDK_INT);
        return result;
    }

    @PluginMethod
    public void getState(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void sync(PluginCall call) {
        String payload = call.getString("payload", "{}");
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        NotificationHelper.sync(getContext(), payload, enabled);
        call.resolve(state());
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        NotificationHelper.setEnabled(getContext(), enabled);
        call.resolve(state());
    }

    @PluginMethod
    public void refresh(PluginCall call) {
        NotificationHelper.updateCurrent(getContext());
        call.resolve(state());
    }

    @PluginMethod
    public void testNotification(PluginCall call) {
        NotificationHelper.showTest(getContext());
        call.resolve();
    }

    @PluginMethod
    public void testNotificationLater(PluginCall call) {
        Integer seconds = call.getInt("seconds", 10);
        NotificationHelper.scheduleTest(getContext(), seconds == null ? 10 : seconds);
        call.resolve();
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(state());
            return;
        }
        if (
            NotificationManagerCompat.from(getContext()).areNotificationsEnabled() ||
            getPermissionState("notifications") == PermissionState.GRANTED
        ) {
            call.resolve(state());
            return;
        }
        requestPermissionForAlias("notifications", call, "permissionCallback");
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        call.resolve(state());
    }

    @PluginMethod
    public void openNotificationSettings(PluginCall call) {
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(
                Settings.EXTRA_APP_PACKAGE,
                getContext().getPackageName()
            );
        } else {
            intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())
            );
        }
        launchSettings(intent, call);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        Intent intent;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            intent = new Intent(
                Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                Uri.parse("package:" + getContext().getPackageName())
            );
        } else {
            intent = new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())
            );
        }
        launchSettings(intent, call);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        launchSettings(
            new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getContext().getPackageName())
            ),
            call
        );
    }

    private void launchSettings(Intent intent, PluginCall call) {
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("无法打开系统设置", error);
        }
    }
}
