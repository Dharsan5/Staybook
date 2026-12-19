package in.staybook.manager;

import android.print.PrintAttributes;
import android.print.PrintManager;
import android.text.TextUtils;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "StaybookPrint")
public class StaybookPrint extends Plugin {
    private WebView receiptView;

    @PluginMethod
    public void receipt(PluginCall call) {
        String text = call.getString("text");
        if (text == null || text.length() > 32000) {
            call.reject("Invalid receipt");
            return;
        }
        getActivity().runOnUiThread(() -> {
            PrintManager manager = getActivity().getSystemService(PrintManager.class);
            if (manager == null || receiptView != null) {
                call.reject("Printing unavailable");
                return;
            }
            receiptView = new WebView(getActivity());
            receiptView.getSettings().setBlockNetworkLoads(true);
            receiptView.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView view, String url) {
                    if (receiptView != view) return;
                    try {
                        String title = "Staybook receipt";
                        manager.print(title, view.createPrintDocumentAdapter(title), new PrintAttributes.Builder().build());
                        call.resolve();
                    } catch (RuntimeException e) {
                        call.reject("Printing unavailable");
                    } finally {
                        receiptView = null;
                    }
                }
            });
            receiptView.loadDataWithBaseURL(null, "<meta charset='utf-8'><h1>Staybook</h1>"
                + "<div style='white-space:pre-wrap;font:16px/1.6 sans-serif'>"
                + TextUtils.htmlEncode(text) + "</div>", "text/html", "UTF-8", null);
        });
    }
}
