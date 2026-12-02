package in.dentistinindia.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

// DentistIn for Dentists. The app shows dentistinindia.in (see
// capacitor.config.json). A tapped dentistinindia.in link (share card,
// WhatsApp alert, clinic dashboard link) opens that exact page inside the app.
public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        openLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        openLink(intent);
    }

    private void openLink(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null || !"https".equals(uri.getScheme())) return;
        String host = uri.getHost();
        if (host == null) return;
        boolean national = host.equals("dentistinindia.in") || host.equals("www.dentistinindia.in");
        // City sites: dentist pages only (same rule as the manifest).
        boolean clinic = host.matches("^(www\\.)?dentistin[a-z]+\\.(in|com)$")
            && uri.getPath() != null && uri.getPath().startsWith("/for-dentists");
        if (!national && !clinic) return;
        final String url = uri.toString();
        if (getBridge() == null || getBridge().getWebView() == null) return;
        getBridge().getWebView().post(() -> getBridge().getWebView().loadUrl(url));
    }
}
