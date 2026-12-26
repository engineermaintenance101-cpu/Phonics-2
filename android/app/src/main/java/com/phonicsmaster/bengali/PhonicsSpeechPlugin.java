package com.phonicsmaster.bengali;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

@CapacitorPlugin(
    name = "PhonicsSpeech",
    permissions = {
        @Permission(
            alias = "microphone",
            strings = { Manifest.permission.RECORD_AUDIO }
        )
    }
)
public class PhonicsSpeechPlugin extends Plugin {
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private SpeechRecognizer recognizer;
    private int sessionGeneration = 0;
    private boolean sessionEnded = true;
    private long lastRmsEmitMs = 0L;

    @PluginMethod
    public void isSupported(PluginCall call) {
        mainHandler.post(() -> {
            boolean available = false;
            if (getContext() != null) {
                try {
                    available = SpeechRecognizer.isRecognitionAvailable(getContext());
                } catch (Exception ignored) {
                    available = false;
                }
            }
            JSObject result = new JSObject();
            result.put("supported", available);
            call.resolve(result);
        });
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphonePermissionCallback");
            return;
        }
        startOnMainThread(call);
    }

    @PermissionCallback
    private void microphonePermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            startOnMainThread(call);
        } else {
            JSObject err = new JSObject();
            err.put("error", "not-allowed");
            err.put("code", SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS);
            notifyListeners("speechError", err);
            JSObject end = new JSObject();
            notifyListeners("speechEnd", end);
            call.reject("Microphone permission denied.");
        }
    }

    private void startOnMainThread(PluginCall call) {
        final String requestedLang = call.getString("lang", "en-GB");
        final String lang = (requestedLang != null && !requestedLang.trim().isEmpty())
                ? requestedLang.trim()
                : "en-GB";

        mainHandler.post(() -> {
            if (getContext() == null) {
                call.reject("Android context unavailable.");
                return;
            }

            boolean available = false;
            try {
                available = SpeechRecognizer.isRecognitionAvailable(getContext());
            } catch (Exception ignored) {
                available = false;
            }

            if (!available) {
                JSObject err = new JSObject();
                err.put("error", "service-unavailable");
                err.put("code", -1);
                notifyListeners("speechError", err);
                call.reject("Android speech recognition service is unavailable.");
                return;
            }

            destroyRecognizerInternal();

            final int myGeneration = ++sessionGeneration;
            sessionEnded = false;
            lastRmsEmitMs = 0L;

            try {
                recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
                recognizer.setRecognitionListener(new RecognitionListener() {
                    @Override
                    public void onReadyForSpeech(Bundle params) {
                        if (myGeneration != sessionGeneration || sessionEnded) return;
                        notifyListeners("speechStart", new JSObject());
                    }

                    @Override
                    public void onBeginningOfSpeech() {
                        // Speech audio detected.
                    }

                    @Override
                    public void onRmsChanged(float rmsdB) {
                        if (myGeneration != sessionGeneration || sessionEnded) return;
                        long now = System.currentTimeMillis();
                        if (now - lastRmsEmitMs < 55L) return;
                        lastRmsEmitMs = now;
                        float normalized = Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f));
                        JSObject payload = new JSObject();
                        payload.put("level", normalized);
                        notifyListeners("speechRms", payload);
                    }

                    @Override
                    public void onBufferReceived(byte[] buffer) {
                        // Unused.
                    }

                    @Override
                    public void onEndOfSpeech() {
                        // Do NOT emit speechEnd here; onResults or onError arrives after this.
                    }

                    @Override
                    public void onError(int error) {
                        if (myGeneration != sessionGeneration || sessionEnded) return;
                        sessionEnded = true;

                        String mapped = mapErrorCode(error);
                        JSObject err = new JSObject();
                        err.put("error", mapped);
                        err.put("code", error);
                        notifyListeners("speechError", err);

                        destroyRecognizerInternal();
                        notifyListeners("speechEnd", new JSObject());
                    }

                    @Override
                    public void onResults(Bundle results) {
                        if (myGeneration != sessionGeneration || sessionEnded) return;
                        sessionEnded = true;

                        ArrayList<String> matches = results != null
                                ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                : null;
                        float[] scores = results != null
                                ? results.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)
                                : null;

                        JSArray alternatives = new JSArray();
                        if (matches != null) {
                            for (int i = 0; i < matches.size(); i++) {
                                String text = matches.get(i);
                                if (text == null || text.trim().isEmpty()) continue;
                                double conf = (scores != null && i < scores.length && scores[i] >= 0f)
                                        ? scores[i]
                                        : 0.0;
                                JSObject item = new JSObject();
                                item.put("transcript", text.trim());
                                item.put("confidence", conf);
                                alternatives.put(item);
                            }
                        }

                        if (alternatives.length() > 0) {
                            JSObject payload = new JSObject();
                            payload.put("alternatives", alternatives);
                            notifyListeners("speechResult", payload);
                        } else {
                            JSObject err = new JSObject();
                            err.put("error", "no-speech");
                            err.put("code", SpeechRecognizer.ERROR_NO_MATCH);
                            notifyListeners("speechError", err);
                        }

                        destroyRecognizerInternal();
                        notifyListeners("speechEnd", new JSObject());
                    }

                    @Override
                    public void onPartialResults(Bundle partialResults) {
                        if (myGeneration != sessionGeneration || sessionEnded) return;
                        ArrayList<String> partials = partialResults != null
                                ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                                : null;
                        if (partials != null && !partials.isEmpty()) {
                            String text = partials.get(0);
                            if (text != null && !text.trim().isEmpty()) {
                                JSObject payload = new JSObject();
                                payload.put("transcript", text.trim());
                                notifyListeners("speechPartial", payload);
                            }
                        }
                    }

                    @Override
                    public void onEvent(int eventType, Bundle params) {
                        // Unused.
                    }
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
                intent.putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
                intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L);
                intent.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 900L);

                recognizer.startListening(intent);

                JSObject result = new JSObject();
                result.put("started", true);
                call.resolve(result);
            } catch (Exception e) {
                sessionEnded = true;
                destroyRecognizerInternal();
                call.reject("Could not start speech recognition: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        mainHandler.post(() -> {
            sessionGeneration++;
            sessionEnded = true;
            destroyRecognizerInternal();
            call.resolve();
        });
    }

    private void destroyRecognizerInternal() {
        if (recognizer != null) {
            try {
                recognizer.cancel();
            } catch (Exception ignored) {
                // Ignore cancel errors during teardown.
            }
            try {
                recognizer.destroy();
            } catch (Exception ignored) {
                // Ignore destroy errors during teardown.
            }
            recognizer = null;
        }
    }

    private String mapErrorCode(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "no-speech";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "not-allowed";
            case SpeechRecognizer.ERROR_RECOGNIZER_BUSY:
                return "busy";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "network";
            case SpeechRecognizer.ERROR_AUDIO:
                return "audio";
            case SpeechRecognizer.ERROR_CLIENT:
                return "client";
            default:
                return "unknown";
        }
    }

    @Override
    protected void handleOnDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        sessionGeneration++;
        sessionEnded = true;
        destroyRecognizerInternal();
        super.handleOnDestroy();
    }
}
