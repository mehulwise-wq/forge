package com.forge.home;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.SeekBar;
import android.widget.TextClock;
import android.widget.TextView;

/** Black and white slide-to-wake screen, shown over the lock screen. */
public class AlarmActivity extends Activity {
    private static final int INK = Color.rgb(233, 233, 229);

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (android.os.Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        float d = getResources().getDisplayMetrics().density;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(Color.BLACK);
        root.setPadding((int) (24 * d), (int) (48 * d), (int) (24 * d), (int) (56 * d));

        TextClock clock = new TextClock(this);
        clock.setTextColor(INK);
        clock.setTextSize(72);
        clock.setGravity(Gravity.CENTER);
        TextView hello = text("Good morning.", 28);
        TextView hint = text("Slide to wake up →", 16);

        LinearLayout top = new LinearLayout(this);
        top.setOrientation(LinearLayout.VERTICAL);
        top.setGravity(Gravity.CENTER);
        top.addView(clock);
        top.addView(hello);
        root.addView(top, new LinearLayout.LayoutParams(-1, 0, 1));
        root.addView(hint);

        SeekBar slide = new SeekBar(this);
        GradientDrawable thumb = new GradientDrawable();
        thumb.setShape(GradientDrawable.OVAL);
        thumb.setColor(INK);
        thumb.setSize((int) (60 * d), (int) (60 * d));
        slide.setThumb(thumb);
        GradientDrawable track = new GradientDrawable();
        track.setColor(Color.rgb(28, 29, 33));
        track.setCornerRadius(40 * d);
        track.setSize(-1, (int) (68 * d));
        slide.setProgressDrawable(track);
        slide.setMinimumHeight((int) (72 * d));
        slide.setSplitTrack(false);
        slide.setPadding((int) (34 * d), (int) (6 * d), (int) (34 * d), (int) (6 * d));
        slide.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            private int from;
            public void onStartTrackingTouch(SeekBar s) { from = -1; }
            public void onProgressChanged(SeekBar s, int p, boolean user) { if (user && from < 0) from = p; }
            public void onStopTrackingTouch(SeekBar s) {
                // Must be dragged from the left, so a single tap at the end does not stop it.
                if (s.getProgress() >= 90 && from >= 0 && from < 30) { Alarms.finish(AlarmActivity.this); finish(); }
                else s.setProgress(0);
            }
        });
        root.addView(slide, new LinearLayout.LayoutParams(-1, (int) (80 * d)));
        setContentView(root);
    }

    private TextView text(String s, int size) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(size);
        t.setTextColor(INK);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 16, 0, 16);
        return t;
    }

    @Override public void onBackPressed() { } // only the slider stops the alarm
}
