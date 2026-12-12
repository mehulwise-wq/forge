package com.forge.home;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Everything that schedules the wake-up alarm, silent mode and reminders. */
final class Alarms {
    static final String WAKE = "com.forge.home.WAKE";
    static final String REMIND = "com.forge.home.REMIND";
    private static final int MAX_REMINDERS = 20;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("forge", Context.MODE_PRIVATE); }
    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel alarm = new NotificationChannel("alarm", "Wake-up alarm", NotificationManager.IMPORTANCE_HIGH);
        alarm.setSound(null, null); // the service plays the sound on the alarm volume
        nm.createNotificationChannel(alarm);
        nm.createNotificationChannel(new NotificationChannel("remind", "Reminders", NotificationManager.IMPORTANCE_DEFAULT));
    }

    private static PendingIntent wakeIntent(Context c) {
        return PendingIntent.getBroadcast(c, 1, new Intent(c, Receiver.class).setAction(WAKE),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static boolean setWake(Context c, long at) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent show = PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), wakeIntent(c));
        } catch (SecurityException e) {
            return false;
        }
        prefs(c).edit().putLong("wake", at).putLong("start", System.currentTimeMillis()).apply();
        return true;
    }

    /** Stops the alarm, restores the ringer and remembers how long he was in bed. */
    static void finish(Context c) {
        SharedPreferences p = prefs(c);
        long start = p.getLong("start", 0), wake = p.getLong("wake", 0);
        c.getSystemService(AlarmManager.class).cancel(wakeIntent(c));
        c.stopService(new Intent(c, AlarmService.class));
        if (start > 0) {
            double hours = Math.round((Math.min(System.currentTimeMillis(), wake) - start) / 1800000.0) / 2.0;
            if (hours >= 1) p.edit().putString("slept", today() + "|" + Math.min(14, hours)).apply();
        }
        p.edit().remove("wake").remove("start").apply();
        unsilence(c);
    }

    static void silence(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (!nm.isNotificationPolicyAccessGranted()) return;
        int before = nm.getCurrentInterruptionFilter();
        if (before != NotificationManager.INTERRUPTION_FILTER_ALL) return; // already quiet: leave it alone
        prefs(c).edit().putBoolean("silenced", true).apply();
        nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALARMS);
    }

    static void unsilence(Context c) {
        if (!prefs(c).getBoolean("silenced", false)) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.isNotificationPolicyAccessGranted()) nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL);
        prefs(c).edit().remove("silenced").apply();
    }

    /** config: {"on":true,"items":[{"id","time":"HH:MM","days":[0..6],"title","body"}],"done":["lunch"]} */
    static void reminders(Context c, String config) {
        prefs(c).edit().putString("reminders", config).putString("doneDay", today()).apply();
        schedule(c);
    }

    static void schedule(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        for (int i = 0; i < MAX_REMINDERS; i++) am.cancel(reminderIntent(c, i));
        try {
            JSONObject cfg = new JSONObject(prefs(c).getString("reminders", "{}"));
            if (!cfg.optBoolean("on")) return;
            JSONArray items = cfg.getJSONArray("items");
            for (int i = 0; i < Math.min(items.length(), MAX_REMINDERS); i++) {
                String[] t = items.getJSONObject(i).getString("time").split(":");
                Calendar at = Calendar.getInstance();
                at.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t[0]));
                at.set(Calendar.MINUTE, Integer.parseInt(t[1]));
                at.set(Calendar.SECOND, 0);
                if (at.getTimeInMillis() <= System.currentTimeMillis() + 1000) at.add(Calendar.DATE, 1);
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), reminderIntent(c, i));
            }
        } catch (Exception ignored) { }
    }

    private static PendingIntent reminderIntent(Context c, int i) {
        return PendingIntent.getBroadcast(c, 100 + i, new Intent(c, Receiver.class).setAction(REMIND).putExtra("i", i),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
