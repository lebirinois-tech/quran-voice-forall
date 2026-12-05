package app.quranaccespourtous.mobile;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;

/** Uses Android's speech service, not the unsupported WebView speech API. */
@CapacitorPlugin(name = "HifzSpeech", permissions = {
    @Permission(alias = "microphone", strings = {Manifest.permission.RECORD_AUDIO})
})
public class HifzSpeechPlugin extends Plugin {
    private SpeechRecognizer recognizer;
    // One microphone capture shared by the recording and the recognizer (Android 13+),
    // because Android gives the microphone to a single consumer at a time.
    private static final int RATE = 16000;
    private static final int MAX_BYTES = RATE * 2 * 60 * 12;
    private AudioRecord audioRecord;
    private Thread captureThread;
    private volatile boolean capturing = false;
    private final ByteArrayOutputStream pcm = new ByteArrayOutputStream();
    private volatile OutputStream pipeOut;

    private static boolean modelDownloadRequested = false;

    private boolean sharedCaptureSupported() { return Build.VERSION.SDK_INT >= 33; }

    private void startCapture() {
        if (capturing) return;
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        audioRecord = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE));
        synchronized (pcm) { pcm.reset(); }
        audioRecord.startRecording();
        capturing = true;
        captureThread = new Thread(() -> {
            byte[] buffer = new byte[3200];
            while (capturing) {
                int n = audioRecord.read(buffer, 0, buffer.length);
                if (n <= 0) continue;
                synchronized (pcm) { if (pcm.size() < MAX_BYTES) pcm.write(buffer, 0, n); }
                OutputStream out = pipeOut;
                if (out != null) {
                    try { out.write(buffer, 0, n); }
                    catch (IOException e) { closePipe(); }
                }
            }
        });
        captureThread.start();
    }

    private synchronized void closePipe() {
        OutputStream out = pipeOut;
        pipeOut = null;
        if (out != null) { try { out.close(); } catch (IOException ignored) {} }
    }

    private void stopCapture() {
        capturing = false;
        closePipe();
        if (captureThread != null) { try { captureThread.join(500); } catch (InterruptedException ignored) {} captureThread = null; }
        if (audioRecord != null) { try { audioRecord.stop(); } catch (Exception ignored) {} audioRecord.release(); audioRecord = null; }
    }

    private static void writeInt(ByteArrayOutputStream o, int v) { o.write(v); o.write(v >> 8); o.write(v >> 16); o.write(v >> 24); }
    private static void writeShort(ByteArrayOutputStream o, int v) { o.write(v); o.write(v >> 8); }

    @PluginMethod
    public void finishRecording(PluginCall call) {
        stopCapture();
        byte[] data;
        synchronized (pcm) { data = pcm.toByteArray(); pcm.reset(); }
        JSObject result = new JSObject();
        if (data.length > 0) {
            ByteArrayOutputStream wav = new ByteArrayOutputStream();
            wav.write('R'); wav.write('I'); wav.write('F'); wav.write('F'); writeInt(wav, 36 + data.length);
            wav.write('W'); wav.write('A'); wav.write('V'); wav.write('E');
            wav.write('f'); wav.write('m'); wav.write('t'); wav.write(' '); writeInt(wav, 16); writeShort(wav, 1); writeShort(wav, 1);
            writeInt(wav, RATE); writeInt(wav, RATE * 2); writeShort(wav, 2); writeShort(wav, 16);
            wav.write('d'); wav.write('a'); wav.write('t'); wav.write('a'); writeInt(wav, data.length);
            wav.write(data, 0, data.length);
            result.put("data", Base64.encodeToString(wav.toByteArray(), Base64.NO_WRAP));
            result.put("mime", "audio/wav");
        }
        call.resolve(result);
    }

    @PluginMethod
    public void available(PluginCall call) {
        JSObject result = new JSObject();
        result.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        result.put("sharedRecording", sharedCaptureSupported());
        call.resolve(result);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphoneGranted");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void microphoneGranted(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            call.reject("Autorisez le microphone dans les réglages Android de l’application.");
            return;
        }
        begin(call);
    }

    private void destroyRecognizer() {
        if (recognizer != null) {
            recognizer.setRecognitionListener(null);
            recognizer.cancel();
            recognizer.destroy();
            recognizer = null;
        }
        closePipe();
    }

    private void begin(PluginCall call) {
        boolean record = Boolean.TRUE.equals(call.getBoolean("record", false)) && sharedCaptureSupported();
        boolean preferOffline = Boolean.TRUE.equals(call.getBoolean("preferOffline", false));
        // false = second attempt for tablets: the default recognizer fed by the shared stream (3 December behaviour).
        final boolean allowOnDevice = !Boolean.FALSE.equals(call.getBoolean("onDevice", true));
        // Background recording: keep our own capture running while Android's recognizer uses its microphone.
        boolean background = !record && Boolean.TRUE.equals(call.getBoolean("background", false));
        getActivity().runOnUiThread(() -> {
            try {
                destroyRecognizer();
                ParcelFileDescriptor readSide = null;
                // Tracking continues without the shared stream: release the capture (its audio is kept).
                if (!record && !background && capturing) stopCapture();
                if (background && !capturing) { try { startCapture(); } catch (Exception e) { stopCapture(); } }
                if (record) {
                    try {
                        startCapture();
                        ParcelFileDescriptor[] pipe = ParcelFileDescriptor.createPipe();
                        readSide = pipe[0];
                        pipeOut = new ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]);
                    } catch (Exception e) { stopCapture(); readSide = null; }
                }
                // The shared stream is honoured by Android's on-device recognizer; the default service of
                // some phones (non-Google voice services) ignores it and then hears nothing while recording.
                final boolean onDevice = allowOnDevice && readSide != null && Build.VERSION.SDK_INT >= 33
                    && SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext());
                final Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                SpeechRecognizer created = null;
                if (onDevice && Build.VERSION.SDK_INT >= 33) {
                    try { created = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext()); } catch (Exception ignored) {}
                }
                recognizer = created != null ? created : SpeechRecognizer.createSpeechRecognizer(getContext());
                final SpeechRecognizer current = recognizer;
                recognizer.setRecognitionListener(new RecognitionListener() {
                    public void onReadyForSpeech(Bundle params) {}
                    public void onBeginningOfSpeech() {}
                    public void onRmsChanged(float rms) {}
                    public void onBufferReceived(byte[] buffer) {}
                    public void onEndOfSpeech() {}
                    public void onEvent(int type, Bundle params) {}
                    public void onPartialResults(Bundle results) { emit(results, false); }
                    public void onResults(Bundle results) { emit(results, true); destroyRecognizer(); }
                    public void onError(int code) {
                        // Arabic on-device model missing: ask Android to download it once (tracking continues meanwhile).
                        if (onDevice && (code == 12 || code == 13) && !modelDownloadRequested && Build.VERSION.SDK_INT >= 33) {
                            modelDownloadRequested = true;
                            try { current.triggerModelDownload(intent); } catch (Exception ignored) {}
                        }
                        JSObject result = new JSObject();
                        result.put("error", code);
                        notifyListeners("result", result);
                        destroyRecognizer();
                    }
                    private void emit(Bundle results, boolean isFinal) {
                        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        JSObject result = new JSObject();
                        result.put("text", matches != null && !matches.isEmpty() ? matches.get(0) : "");
                        result.put("final", isFinal);
                        notifyListeners("result", result);
                    }
                });
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-SA");
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                // A shared audio stream is only accepted by the on-device recognizer (as when it worked on Android 13+).
                if (preferOffline || readSide != null) intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                if (readSide != null) {
                    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, readSide);
                    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
                    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
                    intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE);
                }
                recognizer.startListening(intent);
                call.resolve();
            } catch (Exception error) {
                destroyRecognizer();
                call.reject("Impossible d’accéder au microphone Android.");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        getActivity().runOnUiThread(() -> { destroyRecognizer(); call.resolve(); });
    }

    @Override
    protected void handleOnDestroy() {
        getActivity().runOnUiThread(() -> { destroyRecognizer(); stopCapture(); });
    }
}