package id.sch.nesaka.exambro;

import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends ComponentActivity {
    private static final String EXAMBRO_MARKER = "NesakaExambro/1.0";
    private final String lmsHost = Uri.parse(BuildConfig.LMS_BASE_URL).getHost();
    private WebView webView;
    private TextView loadingMessage;
    private boolean examActive;
    private boolean screenPinningRequested;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleBackNavigation();
            }
        });
        getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SECURE
                        | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_FULLSCREEN);

        handleLaunchIntent(getIntent());
    }

    @Override
    protected void onNewIntent(android.content.Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleLaunchIntent(intent);
    }

    private void handleLaunchIntent(android.content.Intent intent) {
        Uri launchUri = intent.getData();
        String ticket = launchUri == null ? null : launchUri.getQueryParameter("ticket");
        if (launchUri == null
                || !"nesaka-exambro".equals(launchUri.getScheme())
                || !"launch".equals(launchUri.getHost())
                || ticket == null
                || !ticket.matches("[A-Za-z0-9_-]{43}")) {
            showStartInstructions();
            return;
        }

        configureWebView();
        loadingMessage.setText("Menghubungkan ke LMS…");
        loadingMessage.setVisibility(View.VISIBLE);
        byte[] formBody = ("ticket=" + Uri.encode(ticket)).getBytes(StandardCharsets.UTF_8);
        webView.postUrl(BuildConfig.LMS_BASE_URL + "/api/exambro/redeem", formBody);
    }

    private void configureWebView() {
        if (webView != null) return;

        FrameLayout root = new FrameLayout(this);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSafeBrowsingEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " " + EXAMBRO_MARKER);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(webView, false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri target = request.getUrl();
                boolean isLmsHttps = "https".equalsIgnoreCase(target.getScheme())
                        && lmsHost.equalsIgnoreCase(target.getHost());
                return !isLmsHttps;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                CookieManager.getInstance().flush();
                if (loadingMessage == null) return;
                String path = Uri.parse(url).getPath();
                examActive = path != null
                        && path.matches("/dashboard/exams/[^/]+")
                        && !"/dashboard/exams/exambro".equals(path);
                if ("/api/exambro/redeem".equals(Uri.parse(url).getPath())) {
                    loadingMessage.setText(
                            "Tiket tidak berlaku atau sesi tidak dapat dibuka. Kembali ke LMS dan tekan Mulai Ujian CBT lagi.");
                    loadingMessage.setVisibility(View.VISIBLE);
                    return;
                }
                requestScreenPinning();
                loadingMessage.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(
                    WebView view,
                    WebResourceRequest request,
                    WebResourceError error) {
                if (request.isForMainFrame() && loadingMessage != null) {
                    loadingMessage.setText("Koneksi ke LMS gagal. Periksa internet lalu buka kembali ujian dari LMS.");
                    loadingMessage.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onReceivedHttpError(
                    WebView view,
                    WebResourceRequest request,
                    android.webkit.WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400 && loadingMessage != null) {
                    loadingMessage.setText(
                            "Tiket tidak berlaku atau sesi tidak dapat dibuka. Kembali ke LMS dan tekan Mulai Ujian CBT lagi.");
                    loadingMessage.setVisibility(View.VISIBLE);
                }
            }
        });

        loadingMessage = new TextView(this);
        loadingMessage.setText("Menghubungkan ke LMS…");
        loadingMessage.setTextColor(Color.WHITE);
        loadingMessage.setTextSize(16);
        loadingMessage.setGravity(Gravity.CENTER);
        loadingMessage.setBackgroundColor(Color.rgb(15, 23, 42));
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        root.addView(loadingMessage, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
    }

    private void showStartInstructions() {
        TextView message = new TextView(this);
        message.setText(
                "Buka daftar ujian di LMS, lalu tekan “Mulai Ujian CBT” untuk masuk ke Nesaka Exambro.");
        message.setTextColor(Color.rgb(226, 232, 240));
        message.setTextSize(16);
        message.setGravity(Gravity.CENTER);

        Button openLms = new Button(this);
        openLms.setText("Buka LMS");
        openLms.setOnClickListener(view ->
                startActivity(new android.content.Intent(
                        android.content.Intent.ACTION_VIEW,
                        Uri.parse(BuildConfig.LMS_BASE_URL + "/dashboard/exams"))));

        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        content.setPadding(32, 32, 32, 32);
        content.setBackgroundColor(Color.rgb(15, 23, 42));
        content.addView(message, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 160));
        content.addView(openLms);
        setContentView(content);
    }

    private void requestScreenPinning() {
        if (screenPinningRequested) return;
        screenPinningRequested = true;
        try {
            startLockTask();
        } catch (IllegalStateException | SecurityException error) {
            Toast.makeText(
                    this,
                    "Semat layar tidak tersedia; ujian tetap berjalan dalam mode BYOD.",
                    Toast.LENGTH_LONG).show();
        }
    }

    private void handleBackNavigation() {
        if (examActive && webView != null) {
            webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('nesaka-exambro-violation'," +
                            "{detail:{reason:'APP_BACK'}}));",
                    null);
            Toast.makeText(
                    this,
                    "Tombol Kembali diblokir; saat ujian berlangsung, tindakan ini tercatat sebagai pelanggaran.",
                    Toast.LENGTH_SHORT).show();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        finish();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

}
