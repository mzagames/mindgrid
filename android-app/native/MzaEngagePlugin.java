package com.mzagaming.mindgrid;

import android.app.Activity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * 1.8.0: Google Play's own rating card (stars + Submit) and the 24 h "Did you forget MindGrid?" reminder.
 * Used by js/engage.js. Nothing leaves the phone; Play decides whether the rating card appears (quota).
 */
@CapacitorPlugin(name = "MzaEngage")
public class MzaEngagePlugin extends Plugin {

    @PluginMethod
    public void requestReview(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) { call.resolve(); return; }
        activity.runOnUiThread(() -> {
            try {
                ReviewManager m = ReviewManagerFactory.create(activity);
                m.requestReviewFlow().addOnCompleteListener(request -> {
                    if (!request.isSuccessful() || activity.isFinishing()) { call.resolve(); return; }
                    m.launchReviewFlow(activity, request.getResult()).addOnCompleteListener(flow -> call.resolve());
                });
            } catch (RuntimeException e) { call.resolve(); }
        });
    }

    @PluginMethod
    public void scheduleReminder(PluginCall call) {
        int minutes = call.getInt("minutes", 24 * 60);
        String[] titles = { call.getString("title1", ""), call.getString("title2", "") };
        String[] bodies = { call.getString("body1", ""), call.getString("body2", "") };
        MzaReminderReceiver.schedule(getContext(), minutes * 60_000L, titles, bodies);
        call.resolve();
    }

    @PluginMethod
    public void cancelReminder(PluginCall call) {
        MzaReminderReceiver.cancel(getContext());
        call.resolve();
    }

    /** Android 13+: asks once for notification permission (the system dialog); resolves at once. */
    @PluginMethod
    public void requestNotifications(PluginCall call) {
        Activity activity = getActivity();
        boolean needed = activity != null && MzaReminderReceiver.needsPermission(activity);
        if (needed) activity.runOnUiThread(() -> activity.requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 4713));
        JSObject r = new JSObject(); r.put("asked", needed); call.resolve(r);
    }
}
