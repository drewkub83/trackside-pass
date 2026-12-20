package com.tracksidepass.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/** Ask for a Google Play rating (Dec 20 2026). JavaScript side: window.Capacitor.Plugins.Rate (rateMaybe in js/native.js decides WHEN).
 *  Google decides whether the card really appears (quota per person; only for apps installed from Play). Same API as the iPhone plugin. */
@CapacitorPlugin(name = "Rate")
public class RatePlugin extends Plugin {
    @PluginMethod
    public void ask(PluginCall call) {
        ReviewManager m = ReviewManagerFactory.create(getContext());
        m.requestReviewFlow().addOnCompleteListener(t -> {
            JSObject r = new JSObject();
            if (!t.isSuccessful() || getActivity() == null) { r.put("asked", false); call.resolve(r); return; }
            m.launchReviewFlow(getActivity(), t.getResult()).addOnCompleteListener(x -> { r.put("asked", true); call.resolve(r); });
        });
    }
}
