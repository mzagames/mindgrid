package com.mzagaming.mindgrid;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

/**
 * 1.8.0: one local "come back" notification 24 h after the player last left the game, one more 3 days
 * later if they still haven't returned, then nothing until the next visit. Opening the game cancels it.
 */
public class MzaReminderReceiver extends BroadcastReceiver {
    static final String CHANNEL = "play_reminder";
    static final String PREFS = "mza.reminder";
    static final long SECOND_MS = 3L * 24 * 60 * 60 * 1000;

    static void schedule(Context c, long delayMs, String[] titles, String[] bodies) {
        SharedPreferences.Editor e = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putInt("sent", 0);
        for (int i = 0; i < 2; i++) {
            e.putString("title" + i, titles[Math.min(i, titles.length - 1)]);
            e.putString("body" + i, bodies[Math.min(i, bodies.length - 1)]);
        }
        e.apply();
        set(c, System.currentTimeMillis() + delayMs);
    }

    static void cancel(Context c) {
        AlarmManager alarms = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(pending(c));
        NotificationManager notes = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (notes != null) notes.cancel(7);
    }

    static boolean needsPermission(Context c) {
        return Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED;
    }

    @Override public void onReceive(Context c, Intent intent) {
        SharedPreferences prefs = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        int sent = prefs.getInt("sent", 0);
        if (sent >= 2 || needsPermission(c)) return;
        NotificationManager notes = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (notes == null || !notes.areNotificationsEnabled()) return;
        if (Build.VERSION.SDK_INT >= 26) notes.createNotificationChannel(new NotificationChannel(CHANNEL, "Play reminders", NotificationManager.IMPORTANCE_DEFAULT));
        String title = prefs.getString("title" + sent, ""), body = prefs.getString("body" + sent, "");
        if (title.isEmpty()) return;
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (open == null) return;
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 8, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        int icon = c.getResources().getIdentifier("mza_stat_icon", "drawable", c.getPackageName());
        if (icon == 0) icon = c.getApplicationInfo().icon;
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        b.setSmallIcon(icon).setColor(0xff8b5cf6).setContentTitle(title).setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(tap).setAutoCancel(true);
        try { notes.notify(7, b.build()); } catch (SecurityException e) { return; }
        prefs.edit().putInt("sent", sent + 1).apply();
        if (sent + 1 < 2) set(c, System.currentTimeMillis() + SECOND_MS);
    }

    private static void set(Context c, long at) {
        AlarmManager alarms = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        try { alarms.set(AlarmManager.RTC, at, pending(c)); } catch (RuntimeException ignored) { }
    }

    private static PendingIntent pending(Context c) {
        return PendingIntent.getBroadcast(c, 7, new Intent(c, MzaReminderReceiver.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
