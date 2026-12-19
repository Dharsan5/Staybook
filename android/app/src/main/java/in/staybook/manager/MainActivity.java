package in.staybook.manager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void load() {
        registerPlugin(StaybookPrint.class);
        super.load();
    }
}
