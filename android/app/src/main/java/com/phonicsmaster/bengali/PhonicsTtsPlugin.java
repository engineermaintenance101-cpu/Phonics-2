package com.phonicsmaster.bengali;

import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@CapacitorPlugin(name = "PhonicsTts")
public class PhonicsTtsPlugin extends Plugin implements TextToSpeech.OnInitListener {
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ConcurrentHashMap<String, PluginCall> activeCalls = new ConcurrentHashMap<>();
    private final List<PluginCall> pendingVoiceCalls = new CopyOnWriteArrayList<>();

    private TextToSpeech tts;
    private volatile boolean isInitialized = false;
    private volatile boolean isInitializing = false;
    private volatile boolean initFailed = false;
    private PendingSpeakRequest pendingSpeak;

    private static final class PendingSpeakRequest {
        final String text;
        final float rate;
        final String voiceName;
        final PluginCall call;

        PendingSpeakRequest(String text, float rate, String voiceName, PluginCall call) {
            this.text = text;
            this.rate = rate;
            this.voiceName = voiceName;
            this.call = call;
        }
    }

    @Override
    public void load() {
        super.load();
        mainHandler.post(this::ensureTtsInitialized);
    }

    private void ensureTtsInitialized() {
        if (tts != null && (isInitialized || isInitializing)) {
            return;
        }
        if (getContext() == null) {
            initFailed = true;
            return;
        }
        isInitializing = true;
        initFailed = false;
        try {
            tts = new TextToSpeech(getContext().getApplicationContext(), this);
        } catch (Exception e) {
            isInitializing = false;
            isInitialized = false;
            initFailed = true;
            flushPendingWithFailure("Failed to start Android Text-to-Speech engine.");
        }
    }

    @Override
    public void onInit(int status) {
        mainHandler.post(() -> {
            isInitializing = false;
            if (status == TextToSpeech.SUCCESS && tts != null) {
                isInitialized = true;
                initFailed = false;
                configureDefaultLanguage();
                attachProgressListener();
                flushPendingVoiceCalls();

                if (pendingSpeak != null) {
                    PendingSpeakRequest req = pendingSpeak;
                    pendingSpeak = null;
                    performSpeak(req.text, req.rate, req.voiceName, req.call);
                }
            } else {
                isInitialized = false;
                initFailed = true;
                flushPendingWithFailure("Android Text-to-Speech engine is unavailable.");
            }
        });
    }

    private void configureDefaultLanguage() {
        if (tts == null) return;
        int uk = tts.isLanguageAvailable(Locale.UK);
        if (uk >= TextToSpeech.LANG_AVAILABLE) {
            tts.setLanguage(Locale.UK);
            return;
        }
        int us = tts.isLanguageAvailable(Locale.US);
        if (us >= TextToSpeech.LANG_AVAILABLE) {
            tts.setLanguage(Locale.US);
            return;
        }
        tts.setLanguage(Locale.ENGLISH);
    }

    private void attachProgressListener() {
        if (tts == null) return;
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override
            public void onStart(String utteranceId) {
                // Playback started on Android TTS engine.
            }

            @Override
            public void onDone(String utteranceId) {
                resolveUtterance(utteranceId, true, false);
            }

            @Override
            @Deprecated
            public void onError(String utteranceId) {
                resolveUtterance(utteranceId, false, false);
            }

            @Override
            public void onError(String utteranceId, int errorCode) {
                resolveUtterance(utteranceId, false, false);
            }

            @Override
            public void onStop(String utteranceId, boolean interrupted) {
                resolveUtterance(utteranceId, false, true);
            }
        });
    }

    private void resolveUtterance(String utteranceId, boolean completed, boolean interrupted) {
        if (utteranceId == null) return;
        PluginCall call = activeCalls.remove(utteranceId);
        if (call == null) return;
        JSObject result = new JSObject();
        result.put("spoken", completed);
        result.put("interrupted", interrupted);
        call.resolve(result);
    }

    private void resolveAllActiveAsInterrupted() {
        for (String key : activeCalls.keySet()) {
            PluginCall call = activeCalls.remove(key);
            if (call != null) {
                JSObject result = new JSObject();
                result.put("spoken", false);
                result.put("interrupted", true);
                call.resolve(result);
            }
        }
    }

    private void flushPendingWithFailure(String message) {
        if (pendingSpeak != null) {
            PendingSpeakRequest req = pendingSpeak;
            pendingSpeak = null;
            req.call.reject(message);
        }
        flushPendingVoiceCalls();
    }

    private void flushPendingVoiceCalls() {
        JSObject payload = buildVoicesPayload();
        for (PluginCall call : pendingVoiceCalls) {
            call.resolve(payload);
        }
        pendingVoiceCalls.clear();
    }

    private JSObject buildVoicesPayload() {
        JSArray voicesArray = new JSArray();
        if (isInitialized && tts != null) {
            try {
                Set<Voice> rawVoices = tts.getVoices();
                if (rawVoices != null) {
                    List<Voice> englishVoices = new ArrayList<>();
                    for (Voice voice : rawVoices) {
                        Locale locale = voice.getLocale();
                        if (locale != null && "en".equalsIgnoreCase(locale.getLanguage())) {
                            englishVoices.add(voice);
                        }
                    }

                    Collections.sort(englishVoices, new Comparator<Voice>() {
                        @Override
                        public int compare(Voice a, Voice b) {
                            String langA = formatLocaleTag(a.getLocale());
                            String langB = formatLocaleTag(b.getLocale());
                            int aIsGB = langA.toLowerCase(Locale.ROOT).startsWith("en-gb") ? 0 : 1;
                            int bIsGB = langB.toLowerCase(Locale.ROOT).startsWith("en-gb") ? 0 : 1;
                            if (aIsGB != bIsGB) return Integer.compare(aIsGB, bIsGB);

                            int aOffline = a.isNetworkConnectionRequired() ? 1 : 0;
                            int bOffline = b.isNetworkConnectionRequired() ? 1 : 0;
                            if (aOffline != bOffline) return Integer.compare(aOffline, bOffline);

                            String nameA = a.getName() != null ? a.getName() : "";
                            String nameB = b.getName() != null ? b.getName() : "";
                            return nameA.compareToIgnoreCase(nameB);
                        }
                    });

                    for (Voice voice : englishVoices) {
                        JSObject item = new JSObject();
                        item.put("name", voice.getName());
                        item.put("lang", formatLocaleTag(voice.getLocale()));
                        item.put("localService", !voice.isNetworkConnectionRequired());
                        voicesArray.put(item);
                    }
                }
            } catch (Exception ignored) {
                // Return empty list if the TTS engine fails to enumerate voices.
            }
        }

        JSObject result = new JSObject();
        result.put("voices", voicesArray);
        return result;
    }

    private String formatLocaleTag(Locale locale) {
        if (locale == null) return "en-GB";
        String tag = locale.toLanguageTag();
        return (tag != null && !tag.isEmpty()) ? tag : "en-GB";
    }

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject result = new JSObject();
        result.put("supported", !initFailed);
        result.put("ready", isInitialized);
        call.resolve(result);
    }

    @PluginMethod
    public void getVoices(PluginCall call) {
        mainHandler.post(() -> {
            if (isInitialized) {
                call.resolve(buildVoicesPayload());
                return;
            }
            if (initFailed) {
                call.resolve(buildVoicesPayload());
                return;
            }

            pendingVoiceCalls.add(call);
            ensureTtsInitialized();

            // Prevent indefinite hang if a device TTS service never finishes binding.
            mainHandler.postDelayed(() -> {
                if (pendingVoiceCalls.remove(call)) {
                    call.resolve(buildVoicesPayload());
                }
            }, 3000L);
        });
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            JSObject result = new JSObject();
            result.put("spoken", false);
            result.put("interrupted", false);
            call.resolve(result);
            return;
        }

        Float rawRate = call.getFloat("rate", 0.92f);
        float rate = rawRate != null ? rawRate : 0.92f;
        float clampedRate = Math.max(0.3f, Math.min(2.0f, rate));
        String voiceName = call.getString("voiceName", null);

        mainHandler.post(() -> {
            if (pendingSpeak != null) {
                JSObject interrupted = new JSObject();
                interrupted.put("spoken", false);
                interrupted.put("interrupted", true);
                pendingSpeak.call.resolve(interrupted);
                pendingSpeak = null;
            }

            if (!isInitialized) {
                pendingSpeak = new PendingSpeakRequest(text, clampedRate, voiceName, call);
                if (!isInitializing) {
                    if (tts != null) {
                        try {
                            tts.shutdown();
                        } catch (Exception ignored) {
                            // Ignore cleanup error before re-initializing.
                        }
                        tts = null;
                    }
                    ensureTtsInitialized();
                }
                return;
            }

            performSpeak(text, clampedRate, voiceName, call);
        });
    }

    private void performSpeak(String text, float rate, String voiceName, PluginCall call) {
        if (tts == null || !isInitialized) {
            call.reject("Android Text-to-Speech is not ready.");
            return;
        }

        resolveAllActiveAsInterrupted();

        try {
            boolean voiceApplied = false;
            if (voiceName != null && !voiceName.trim().isEmpty()) {
                Set<Voice> voices = tts.getVoices();
                if (voices != null) {
                    for (Voice v : voices) {
                        if (voiceName.equals(v.getName())) {
                            int res = tts.setVoice(v);
                            voiceApplied = (res != TextToSpeech.ERROR);
                            break;
                        }
                    }
                }
            }
            if (!voiceApplied) {
                configureDefaultLanguage();
            }

            tts.setPitch(1.0f);
            tts.setSpeechRate(rate);

            String utteranceId = UUID.randomUUID().toString();
            activeCalls.put(utteranceId, call);

            int status = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId);
            if (status == TextToSpeech.ERROR) {
                activeCalls.remove(utteranceId);
                call.reject("Failed to play speech audio.");
            }
        } catch (Exception e) {
            call.reject("Speech synthesis error: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        mainHandler.post(() -> {
            if (pendingSpeak != null) {
                JSObject interrupted = new JSObject();
                interrupted.put("spoken", false);
                interrupted.put("interrupted", true);
                pendingSpeak.call.resolve(interrupted);
                pendingSpeak = null;
            }
            resolveAllActiveAsInterrupted();
            if (tts != null) {
                try {
                    tts.stop();
                } catch (Exception ignored) {
                    // Ignore stop failures during teardown.
                }
            }
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        resolveAllActiveAsInterrupted();
        pendingVoiceCalls.clear();
        if (pendingSpeak != null) {
            JSObject interrupted = new JSObject();
            interrupted.put("spoken", false);
            interrupted.put("interrupted", true);
            pendingSpeak.call.resolve(interrupted);
            pendingSpeak = null;
        }
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Exception ignored) {
                // Ignore shutdown errors.
            }
            tts = null;
        }
        isInitialized = false;
        isInitializing = false;
        super.handleOnDestroy();
    }
}
