package com.tempo.planner;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.text.TextUtils;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Builds the two native notification channels used by Tempo:
 * a silent ongoing "current task" card and a loud, lockscreen-visible deadline reminder.
 * All data is mirrored into SharedPreferences so alarms and the ongoing card still work
 * after the WebView is gone (app swiped away, device rebooted, etc.).
 */
public final class NotificationHelper {

    public static final String PREFS = "tempo_notifications";
    public static final String KEY_TASKS = "tasks_json";
    public static final String KEY_ENABLED = "enabled";
    public static final String KEY_CODES = "alarm_codes";

    public static final String CHANNEL_CURRENT = "tempo_current";
    public static final String CHANNEL_DEADLINE = "tempo_deadline";

    static final String ACTION_ALARM = "com.tempo.planner.NOTIFICATION_ALARM";
    static final String EXTRA_KIND = "kind";
    static final String EXTRA_TASK_ID = "task_id";
    static final String EXTRA_TITLE = "title";
    static final String EXTRA_DUE = "due";
    static final String EXTRA_DATE_ONLY = "date_only";

    static final String KIND_DEADLINE = "deadline";
    static final String KIND_REFRESH = "refresh";
    static final String KIND_TEST = "test";

    public static final int NOTIFICATION_CURRENT = 41001;

    static final int REQUEST_CURRENT = 51001;
    static final int REQUEST_REFRESH = 51002;
    static final int REQUEST_TEST_ALARM = 51003;

    private static final int CODE_BASE = 1_000_000;
    private static final int CODE_SLOTS = 4;

    private NotificationHelper() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static boolean isEnabled(Context context) {
        return prefs(context).getBoolean(KEY_ENABLED, true);
    }

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;

        NotificationChannel current = new NotificationChannel(
            CHANNEL_CURRENT,
            "当前任务",
            NotificationManager.IMPORTANCE_LOW
        );
        current.setDescription("在通知栏常驻显示正在进行的任务，不发出声音");
        current.setShowBadge(false);
        current.setSound(null, null);
        current.enableVibration(false);
        current.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(current);

        NotificationChannel deadline = new NotificationChannel(
            CHANNEL_DEADLINE,
            "截止提醒",
            NotificationManager.IMPORTANCE_HIGH
        );
        deadline.setDescription("任务到期时提醒，并在锁屏上直接显示任务名称");
        deadline.setShowBadge(true);
        deadline.enableVibration(true);
        deadline.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(deadline);
    }

    static boolean canScheduleExact(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        return manager != null && manager.canScheduleExactAlarms();
    }

    static JSONObject state(Context context) {
        JSONObject result = new JSONObject();
        try {
            result.put("enabled", isEnabled(context));
            result.put(
                "granted",
                NotificationManagerCompat.from(context).areNotificationsEnabled()
            );
            result.put("exactAlarm", canScheduleExact(context));
            result.put("sdk", Build.VERSION.SDK_INT);
        } catch (JSONException ignored) {
            // Values are primitives, this cannot happen.
        }
        return result;
    }

    // ---------------------------------------------------------------------
    // Syncing task data from the WebView
    // ---------------------------------------------------------------------

    public static void sync(Context context, String payload, boolean enabled) {
        ensureChannels(context);
        SharedPreferences preferences = prefs(context);
        JSONArray tasks;
        try {
            tasks = new JSONArray(preferences.getString(KEY_TASKS, "[]"));
        } catch (JSONException error) {
            tasks = new JSONArray();
        }
        if (!TextUtils.isEmpty(payload)) {
            try {
                JSONObject root = new JSONObject(payload);
                JSONArray incoming = root.optJSONArray("tasks");
                if (incoming != null) tasks = incoming;
            } catch (JSONException ignored) {
                // Keep the previous snapshot if the payload is malformed.
            }
        }

        preferences
            .edit()
            .putString(KEY_TASKS, tasks.toString())
            .putBoolean(KEY_ENABLED, enabled)
            .apply();

        if (!enabled) {
            cancelScheduled(context);
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_CURRENT);
            return;
        }
        rescheduleAll(context);
        updateCurrent(context);
    }

    public static void setEnabled(Context context, boolean enabled) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply();
        if (!enabled) {
            cancelScheduled(context);
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_CURRENT);
            return;
        }
        rescheduleAll(context);
        updateCurrent(context);
    }

    static JSONArray readTasks(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY_TASKS, "[]"));
        } catch (JSONException error) {
            return new JSONArray();
        }
    }

    // ---------------------------------------------------------------------
    // Alarm scheduling
    // ---------------------------------------------------------------------

    public static void rescheduleAll(Context context) {
        ensureChannels(context);
        cancelScheduled(context);
        if (!isEnabled(context)) {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_CURRENT);
            return;
        }

        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;

        JSONArray tasks = readTasks(context);
        // Always try the exact API: the OS check can lag behind a freshly granted
        // permission, while the try/catch below still falls back when it is denied.
        boolean exact = true;
        long now = System.currentTimeMillis();
        List<Integer> codes = new ArrayList<>();

        for (int index = 0; index < tasks.length(); index++) {
            JSONObject task = tasks.optJSONObject(index);
            if (task == null) continue;
            String status = task.optString("status", "todo");
            if ("done".equals(status)) continue;

            long due = task.optLong("due", 0L);
            if (due <= 0L) continue;
            String id = task.optString("id", "");
            if (TextUtils.isEmpty(id)) continue;
            boolean dateOnly = task.optBoolean("dateOnly", false);
            String title = task.optString("title", "未命名任务");

            List<Long> moments = new ArrayList<>();
            if (dateOnly) {
                long previousEvening = atLocal(due, -1, 18, 0);
                long sameDayMorning = atLocal(due, 0, 9, 0);
                long sameDayEvening = atLocal(due, 0, 18, 0);
                long grace = now + 60_000L;
                if (previousEvening > grace) moments.add(previousEvening);
                if (sameDayMorning > grace) moments.add(sameDayMorning);
                if (moments.isEmpty()) {
                    // Both preferred reminders already passed: fall back to the evening
                    // of the due day, then to the deadline itself.
                    long fallback = sameDayEvening > grace ? sameDayEvening : due;
                    if (fallback > grace) moments.add(fallback);
                }
            } else if (due > now + 60_000L) {
                moments.add(due);
            }

            int base = baseCode(id);
            for (int slot = 0; slot < moments.size() && slot < CODE_SLOTS; slot++) {
                int code = base + slot;
                scheduleAlarm(
                    context,
                    manager,
                    exact,
                    code,
                    moments.get(slot),
                    KIND_DEADLINE,
                    id,
                    title,
                    due,
                    dateOnly
                );
                codes.add(code);
            }
        }

        long refreshAt = nextRefreshAt(tasks, System.currentTimeMillis());
        if (refreshAt > 0L) {
            scheduleAlarm(
                context,
                manager,
                exact,
                REQUEST_REFRESH,
                refreshAt,
                KIND_REFRESH,
                "",
                "",
                0L,
                false
            );
            codes.add(REQUEST_REFRESH);
        }

        storeCodes(context, codes);
    }

    private static void scheduleAlarm(
        Context context,
        AlarmManager manager,
        boolean exact,
        int code,
        long at,
        String kind,
        String taskId,
        String title,
        long due,
        boolean dateOnly
    ) {
        Intent intent = new Intent(context, NotificationAlarmReceiver.class)
            .setAction(ACTION_ALARM)
            .putExtra(EXTRA_KIND, kind)
            .putExtra(EXTRA_TASK_ID, taskId)
            .putExtra(EXTRA_TITLE, title)
            .putExtra(EXTRA_DUE, due)
            .putExtra(EXTRA_DATE_ONLY, dateOnly);
        PendingIntent pending = pendingIntent(context, code, intent);
        if (pending == null) return;

        long when = Math.max(at, System.currentTimeMillis() + 2_000L);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                if (exact) {
                    manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pending);
                } else {
                    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pending);
                }
            } else {
                manager.setExact(AlarmManager.RTC_WAKEUP, when, pending);
            }
        } catch (SecurityException denied) {
            // Exact alarms were revoked at runtime; fall back to the inexact API.
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pending);
        }
    }

    private static PendingIntent pendingIntent(Context context, int code, Intent intent) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, code, intent, flags);
    }

    private static void cancelScheduled(Context context) {
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        SharedPreferences preferences = prefs(context);
        String stored = preferences.getString(KEY_CODES, "");
        if (manager != null && !TextUtils.isEmpty(stored)) {
            for (String value : stored.split(",")) {
                try {
                    int code = Integer.parseInt(value.trim());
                    Intent intent = new Intent(context, NotificationAlarmReceiver.class).setAction(
                        ACTION_ALARM
                    );
                    PendingIntent pending = pendingIntent(context, code, intent);
                    if (pending != null) {
                        manager.cancel(pending);
                        pending.cancel();
                    }
                    // Clean up a reminder that already fired for this task.
                    NotificationManagerCompat.from(context).cancel(code);
                } catch (NumberFormatException ignored) {
                    // Skip corrupted entries.
                }
            }
        }
        preferences.edit().putString(KEY_CODES, "").apply();
    }

    private static void storeCodes(Context context, List<Integer> codes) {
        StringBuilder builder = new StringBuilder();
        for (int index = 0; index < codes.size(); index++) {
            if (index > 0) builder.append(',');
            builder.append(codes.get(index));
        }
        prefs(context).edit().putString(KEY_CODES, builder.toString()).apply();
    }

    private static long nextRefreshAt(JSONArray tasks, long now) {
        boolean hasOpenTask = false;
        long candidate = endOfDay(now) + 5 * 60_000L;
        for (int index = 0; index < tasks.length(); index++) {
            JSONObject task = tasks.optJSONObject(index);
            if (task == null) continue;
            if ("done".equals(task.optString("status", "todo"))) continue;
            hasOpenTask = true;
            long start = task.optLong("start", 0L);
            long end = task.optLong("end", 0L);
            long due = task.optLong("due", 0L);
            long finish = end > 0 ? end : due;
            if (start > now && start < candidate) candidate = start + 5_000L;
            if (finish > now && finish < candidate) candidate = finish + 5_000L;
        }
        if (!hasOpenTask) return 0L;
        // Never wake more than once an hour just to refresh the card.
        long cap = now + 60 * 60_000L;
        if (candidate > cap) candidate = cap;
        return Math.max(candidate, now + 5 * 60_000L);
    }

    // ---------------------------------------------------------------------
    // Ongoing "current task" notification
    // ---------------------------------------------------------------------

    @SuppressLint("MissingPermission")
    public static void updateCurrent(Context context) {
        ensureChannels(context);
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (!isEnabled(context)) {
            manager.cancel(NOTIFICATION_CURRENT);
            return;
        }
        if (!manager.areNotificationsEnabled()) {
            manager.cancel(NOTIFICATION_CURRENT);
            return;
        }

        JSONArray tasks = readTasks(context);
        Display display = pickDisplay(tasks, System.currentTimeMillis());
        if (display == null) {
            manager.cancel(NOTIFICATION_CURRENT);
            return;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            context,
            CHANNEL_CURRENT
        )
            .setSmallIcon(R.drawable.ic_stat_tempo)
            .setContentTitle(display.title)
            .setContentText(display.text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(display.text))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setContentIntent(openAppIntent(context, REQUEST_CURRENT))
            .setColor(0xFF2F6FEB);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder.setChannelId(CHANNEL_CURRENT);
        }
        manager.notify(NOTIFICATION_CURRENT, builder.build());
    }

    @SuppressLint("MissingPermission")
    static void showDeadline(Context context, String taskId, String title, long due, boolean dateOnly) {
        ensureChannels(context);
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (!isEnabled(context) || !manager.areNotificationsEnabled()) return;

        long now = System.currentTimeMillis();
        String label = deadlineLabel(now, due, dateOnly);
        String safeTitle = TextUtils.isEmpty(title) ? "任务即将到期" : title;
        String text = "「" + safeTitle + "」" + label;

        int id = baseCode(taskId);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            context,
            CHANNEL_DEADLINE
        )
            .setSmallIcon(R.drawable.ic_stat_tempo)
            .setContentTitle("截止提醒 · " + safeTitle)
            .setContentText(label)
            .setStyle(
                new NotificationCompat.BigTextStyle().bigText(text + "\n打开 Tempo 查看任务详情。")
            )
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setShowWhen(true)
            .setWhen(due > 0 ? due : now)
            .setContentIntent(openAppIntent(context, id))
            .setColor(0xFFE5484D);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            builder.setChannelId(CHANNEL_DEADLINE);
        }
        manager.notify(id, builder.build());
    }

    @SuppressLint("MissingPermission")
    static void showTest(Context context) {
        ensureChannels(context);
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (!manager.areNotificationsEnabled()) return;

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
            context,
            CHANNEL_DEADLINE
        )
            .setSmallIcon(R.drawable.ic_stat_tempo)
            .setContentTitle("Tempo 测试提醒")
            .setContentText("能在锁屏上看到这条通知，说明提醒已经生效。")
            .setStyle(
                new NotificationCompat.BigTextStyle().bigText(
                    "能在锁屏上看到这条通知，说明提醒已经生效。\n" +
                    "也可以收起手机、等待几秒后再点亮屏幕检查。"
                )
            )
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setShowWhen(true)
            .setWhen(System.currentTimeMillis())
            .setContentIntent(openAppIntent(context, 99001))
            .setColor(0xFFE5484D);
        manager.notify(99001, builder.build());
    }

    /**
     * Fires the test card through the real alarm path, so the lock-screen result
     * matches a deadline reminder that arrives while the phone is locked.
     */
    static void scheduleTest(Context context, int seconds) {
        ensureChannels(context);
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;

        int delay = Math.max(3, Math.min(seconds, 300));
        long at = System.currentTimeMillis() + delay * 1000L;
        Intent intent = new Intent(context, NotificationAlarmReceiver.class)
            .setAction(ACTION_ALARM)
            .putExtra(EXTRA_KIND, KIND_TEST);
        PendingIntent pending = pendingIntent(context, REQUEST_TEST_ALARM, intent);
        if (pending == null) return;

        try {
            manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        } catch (SecurityException denied) {
            manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending);
        }
    }

    public static void handleAlarm(Context context, Intent intent) {
        if (intent == null) return;
        String kind = intent.getStringExtra(EXTRA_KIND);
        if (KIND_TEST.equals(kind)) {
            showTest(context);
            updateCurrent(context);
            return;
        }
        if (KIND_DEADLINE.equals(kind)) {
            showDeadline(
                context,
                intent.getStringExtra(EXTRA_TASK_ID),
                intent.getStringExtra(EXTRA_TITLE),
                intent.getLongExtra(EXTRA_DUE, 0L),
                intent.getBooleanExtra(EXTRA_DATE_ONLY, false)
            );
        }
        updateCurrent(context);
        if (KIND_REFRESH.equals(kind)) {
            rescheduleAll(context);
        }
    }

    // ---------------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------------

    private static PendingIntent openAppIntent(Context context, int requestCode) {
        Intent launch = new Intent(context, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, launch, flags);
    }

    static int baseCode(String taskId) {
        int hash = taskId == null ? 0 : taskId.hashCode();
        int bucket = (hash & 0x7FFFFFFF) % 200_000;
        return CODE_BASE + bucket * CODE_SLOTS;
    }

    private static long atLocal(long reference, int dayOffset, int hour, int minute) {
        Calendar calendar = Calendar.getInstance();
        calendar.setTimeInMillis(reference);
        calendar.add(Calendar.DAY_OF_YEAR, dayOffset);
        calendar.set(Calendar.HOUR_OF_DAY, hour);
        calendar.set(Calendar.MINUTE, minute);
        calendar.set(Calendar.SECOND, 0);
        calendar.set(Calendar.MILLISECOND, 0);
        return calendar.getTimeInMillis();
    }

    private static long endOfDay(long reference) {
        Calendar calendar = Calendar.getInstance();
        calendar.setTimeInMillis(reference);
        calendar.set(Calendar.HOUR_OF_DAY, 23);
        calendar.set(Calendar.MINUTE, 59);
        calendar.set(Calendar.SECOND, 59);
        calendar.set(Calendar.MILLISECOND, 999);
        return calendar.getTimeInMillis();
    }

    private static long startOfDay(long reference) {
        Calendar calendar = Calendar.getInstance();
        calendar.setTimeInMillis(reference);
        calendar.set(Calendar.HOUR_OF_DAY, 0);
        calendar.set(Calendar.MINUTE, 0);
        calendar.set(Calendar.SECOND, 0);
        calendar.set(Calendar.MILLISECOND, 0);
        return calendar.getTimeInMillis();
    }

    private static boolean sameDay(long a, long b) {
        Calendar first = Calendar.getInstance();
        first.setTimeInMillis(a);
        Calendar second = Calendar.getInstance();
        second.setTimeInMillis(b);
        return (
            first.get(Calendar.YEAR) == second.get(Calendar.YEAR) &&
            first.get(Calendar.DAY_OF_YEAR) == second.get(Calendar.DAY_OF_YEAR)
        );
    }

    private static String formatTime(long millis) {
        return new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(millis));
    }

    private static String formatDate(long millis) {
        return new SimpleDateFormat("M 月 d 日", Locale.CHINA).format(new Date(millis));
    }

    private static String deadlineLabel(long now, long due, boolean dateOnly) {
        if (due <= 0L) return "任务已到期";
        if (due <= now) return dateOnly ? "今天已到截止日" : "已到截止时间";
        String clock = formatTime(due);
        if (sameDay(now, due)) {
            return dateOnly ? "今天截止" : "今天 " + clock + " 截止";
        }
        Calendar tomorrow = Calendar.getInstance();
        tomorrow.setTimeInMillis(now);
        tomorrow.add(Calendar.DAY_OF_YEAR, 1);
        if (sameDay(tomorrow.getTimeInMillis(), due)) {
            return dateOnly ? "明天截止" : "明天 " + clock + " 截止";
        }
        return formatDate(due) + (dateOnly ? " 截止" : " " + clock + " 截止");
    }

    private static final class Display {

        final String title;
        final String text;

        Display(String title, String text) {
            this.title = title;
            this.text = text;
        }
    }

    private static Display pickDisplay(JSONArray tasks, long now) {
        long todayStart = startOfDay(now);
        long todayEnd = endOfDay(now);

        JSONObject active = null;
        long activeFinish = Long.MAX_VALUE;
        JSONObject next = null;
        long nextStart = Long.MAX_VALUE;
        JSONObject dueToday = null;
        long dueTodayAt = Long.MAX_VALUE;
        JSONObject overdue = null;
        long overdueAt = Long.MAX_VALUE;
        int overdueCount = 0;
        JSONObject plain = null;
        int openCount = 0;

        for (int index = 0; index < tasks.length(); index++) {
            JSONObject task = tasks.optJSONObject(index);
            if (task == null) continue;
            if ("done".equals(task.optString("status", "todo"))) continue;
            openCount++;

            long start = task.optLong("start", 0L);
            long end = task.optLong("end", 0L);
            long due = task.optLong("due", 0L);
            long finish = end > 0 ? end : due;

            if (start > 0 && start <= now) {
                boolean running = finish > now;
                boolean openEndedToday = finish <= 0 && start >= todayStart;
                if ((running || openEndedToday) && (finish > 0 ? finish : Long.MAX_VALUE) <= activeFinish) {
                    active = task;
                    activeFinish = finish > 0 ? finish : Long.MAX_VALUE;
                }
            }
            if (start > now && start <= todayEnd && start < nextStart) {
                next = task;
                nextStart = start;
            }
            if (due > 0) {
                if (due < now) {
                    overdueCount++;
                    if (overdue == null || due < overdueAt) {
                        overdue = task;
                        overdueAt = due;
                    }
                } else if (due <= todayEnd && due < dueTodayAt) {
                    dueToday = task;
                    dueTodayAt = due;
                }
            }
            if (plain == null && start <= 0 && due <= 0) {
                plain = task;
            }
        }

        if (openCount == 0) return null;

        if (active != null) {
            String title = active.optString("title", "未命名任务");
            long start = active.optLong("start", 0L);
            long end = active.optLong("end", 0L);
            long due = active.optLong("due", 0L);
            String detail;
            if (end > 0) {
                detail = "进行中 · " + formatTime(start) + " – " + formatTime(end);
            } else if (due > 0) {
                detail = "进行中 · 截止 " + formatTime(due);
            } else {
                detail = "进行中 · 今天";
            }
            return new Display("当前任务 · " + title, detail);
        }

        if (next != null) {
            String title = next.optString("title", "未命名任务");
            return new Display(
                "下一项 · " + title,
                formatTime(next.optLong("start", 0L)) + " 开始"
            );
        }

        if (dueToday != null) {
            String title = dueToday.optString("title", "未命名任务");
            boolean dateOnly = dueToday.optBoolean("dateOnly", false);
            return new Display(
                "今天截止 · " + title,
                dateOnly ? "今天截止" : "截止 " + formatTime(dueToday.optLong("due", 0L))
            );
        }

        if (overdue != null) {
            String title = overdue.optString("title", "未命名任务");
            String detail =
                overdueCount > 1
                    ? "「" + title + "」等 " + overdueCount + " 项未完成"
                    : "「" + title + "」已逾期";
            return new Display("已逾期 · " + title, detail);
        }

        if (plain != null) {
            String title = plain.optString("title", "未命名任务");
            String detail = openCount > 1 ? "共 " + openCount + " 项待完成" : "待完成";
            return new Display("待办 · " + title, detail);
        }

        return new Display("待办任务", openCount + " 项未完成");
    }
}
