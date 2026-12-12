package com.forge.home;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Rings on the alarm volume until he slides to wake. */
public class AlarmService extends Service {
    static boolean ringing;
    private MediaPlayer player;
    private PowerManager.WakeLock lock;

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        Alarms.channels(this);
        PendingIntent screen = PendingIntent.getActivity(this, 4,
                new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(this, "alarm")
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Wake up").setContentText("Tap, then slide to stop the alarm")
                .setCategory(Notification.CATEGORY_ALARM).setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true).setContentIntent(screen).setFullScreenIntent(screen, true).build();
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(1, n);
        if (!ringing) { ringing = true; ring(); }
        return START_STICKY;
    }

    private void ring() {
        lock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "forge:alarm");
        lock.acquire(15 * 60 * 1000L);
        String song = Alarms.prefs(this).getString("song", null);
        if (song == null || !play(Uri.parse(song))) {
            if (!play(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)))
                play(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE));
        }
        getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(new long[]{0, 600, 600}, 0));
    }

    private boolean play(Uri uri) {
        MediaPlayer p = new MediaPlayer();
        try {
            p.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());
            p.setDataSource(this, uri);
            p.setLooping(true);
            p.prepare();
            p.start();
            player = p;
            return true;
        } catch (Exception e) {
            p.release();
            return false;
        }
    }

    @Override public void onDestroy() {
        if (player != null) player.release();
        player = null;
        ringing = false;
        getSystemService(Vibrator.class).cancel();
        if (lock != null && lock.isHeld()) lock.release();
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
