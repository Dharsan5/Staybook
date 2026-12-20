import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';

import '../core/design.dart';
import '../core/service.dart';

class SandboxCheckout extends ConsumerStatefulWidget {
  final String booking;
  final VoidCallback reload;
  const SandboxCheckout(this.booking, this.reload, {super.key});
  @override
  ConsumerState<SandboxCheckout> createState() => _CheckoutState();
}

class _CheckoutState extends ConsumerState<SandboxCheckout> {
  Razorpay? gateway;
  bool pending = false;
  void finish(String notice) {
    if (!mounted) return;
    message(context, notice);
    widget.reload();
  }

  Future<void> paid(PaymentSuccessResponse payment) async {
    try {
      final r = await ref.read(service).call('verify', {
        'id': widget.booking,
        'payment': payment.paymentId,
        'signature': payment.signature,
      });
      finish(
        r['state'] == 'captured'
            ? 'Test payment verified. Test stay confirmed.'
            : 'Review test payment status in Trips.',
      );
    } catch (e) {
      finish('Verification incomplete. Check Trips before retrying.');
    }
  }

  Future<void> start() async {
    if (!kDebugMode || pending) return;
    final result = await ref.read(service).call('order', {
      'id': widget.booking,
    });
    if (!mounted) return;
    if (!(result['key'] as String).startsWith('rzp_test_')) {
      throw const Problem('Test key required.');
    }
    setState(() => pending = true);
    gateway = Razorpay()
      ..on(Razorpay.EVENT_PAYMENT_SUCCESS, paid)
      ..on(
        Razorpay.EVENT_PAYMENT_ERROR,
        (PaymentFailureResponse error) =>
            finish('Checkout stopped. Review the hold in Trips.'),
      )
      ..on(
        Razorpay.EVENT_EXTERNAL_WALLET,
        (ExternalWalletResponse response) =>
            finish('Check payment status in Trips.'),
      );
    gateway!.open({
      'key': result['key'],
      'order_id': result['order'],
      'amount': result['amount'],
      'currency': 'INR',
      'name': 'Staybook test',
      'description': 'Synthetic reservation only',
      'retry': {'enabled': false},
    });
  }

  @override
  void dispose() {
    gateway?.clear();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      ActionButton('Open Razorpay test checkout', pending ? null : start);
}
