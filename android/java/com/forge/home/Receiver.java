package com.forge.home;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONObject;

public class Receiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        Alarms.channels(c);
        String action = String.valueOf(intent.getAction());
        if (Alarms.WAKE.equals(action)) {
            c.startForegroundService(new Intent(c, AlarmService.class));
        } else if (Alarms.REMIND.equals(action)) {
            remind(c, intent.getIntExtra("i", 0));
            Alarms.schedule(c);
        } else {
            // Phone restarted, app updated or clock changed: set everything again.
            long wake = Alarms.prefs(c).getLong("wake", 0), start = Alarms.prefs(c).getLong("start", 0);
            if (wake > 0) {
                Alarms.setWake(c, Math.max(wake, System.currentTimeMillis() + 3000));
                Alarms.prefs(c).edit().putLong("start", start).apply();
            }
            Alarms.schedule(c);
        }
    }

    private void remind(Context c, int i) {
        try {
            JSONObject cfg = new JSONObject(Alarms.prefs(c).getString("reminders", "{}"));
            JSONObject item = cfg.getJSONArray("items").getJSONObject(i);
            JSONArray days = item.optJSONArray("days");
            if (days != null) {
                int today = (Calendar.getInstance().get(Calendar.DAY_OF_WEEK) + 5) % 7; // Monday = 0
                boolean wanted = false;
                for (int d = 0; d < days.length(); d++) wanted |= days.getInt(d) == today;
                if (!wanted) return;
            }
            JSONArray done = cfg.optJSONArray("done");
            if (done != null && Alarms.today().equals(Alarms.prefs(c).getString("doneDay", "")))
                for (int d = 0; d < done.length(); d++) if (done.getString(d).equals(item.getString("id"))) return;
            PendingIntent open = PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            c.getSystemService(NotificationManager.class).notify(200 + i, new Notification.Builder(c, "remind")
                    .setSmallIcon(android.R.drawable.ic_popup_reminder)
                    .setContentTitle(item.getString("title")).setContentText(item.getString("body"))
                    .setContentIntent(open).setAutoCancel(true).build());
        } catch (Exception ignored) { }
    }
}
