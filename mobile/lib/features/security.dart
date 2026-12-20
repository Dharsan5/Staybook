import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../core/design.dart';
import '../core/service.dart';

class SecurityPage extends ConsumerStatefulWidget {
  final bool reset;
  const SecurityPage({super.key, required this.reset});
  @override
  ConsumerState<SecurityPage> createState() => _SecurityPageState();
}

class _SecurityPageState extends ConsumerState<SecurityPage>
    with WidgetsBindingObserver {
  final form = GlobalKey<FormState>();
  final fields = <String, String>{};
  String? code;
  bool reveal = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    fields.clear();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed && reveal) {
      setState(() => reveal = false);
    }
  }

  Widget input(
    String key,
    String label, {
    bool secret = false,
    int limit = 128,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextFormField(
      autocorrect: false,
      enableSuggestions: false,
      obscureText: secret,
      maxLength: limit,
      keyboardType: key == 'otp' ? TextInputType.number : TextInputType.text,
      textInputAction: key == 'otp'
          ? TextInputAction.done
          : TextInputAction.next,
      decoration: InputDecoration(
        labelText: label,
        counterText: '',
        errorMaxLines: 3,
      ),
      onChanged: (value) => fields[key] = value,
      validator: (v) {
        final text = v ?? '';
        if (text.isEmpty) return 'Enter $label';
        if (key == 'otp' && !RegExp(r'^\d{6}$').hasMatch(text)) {
          return 'Enter six digits';
        }
        if (key == 'recovery' && text.length != 43) {
          return 'Enter all 43 characters';
        }
        if (key == 'password' && text.trim().length < 16) {
          return 'Use at least 16 characters';
        }
        if (key == 'repeat' && fields['password'] != text) {
          return 'Passphrases must match';
        }
        return null;
      },
    ),
  );
  Future<void> submit() async {
    if (!form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    final result = await ref
        .read(service)
        .call(
          widget.reset ? 'reset' : 'recovery',
          {...fields}..remove('repeat'),
        );
    if (!mounted) return;
    fields.clear();
    if (widget.reset) {
      message(
        context,
        'Passphrase changed. Sign in with the next authenticator code.',
      );
      context.pop(true);
    } else {
      setState(() => code = result['recovery'] as String);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(widget.reset ? 'Reset passphrase' : 'Account security'),
      ),
      body: PageBody([
        if (code != null) ...[
          Text('Save your recovery code', style: t.textTheme.headlineSmall),
          gap,
          const Text(
            'Keep this code in a password manager, separate from your authenticator. This screen is the only place you can view it.',
          ),
          gap,
          SelectableText(
            reveal ? code! : 'Code hidden',
            style: t.textTheme.titleMedium,
          ),
          TextButton.icon(
            onPressed: () => setState(() => reveal = !reveal),
            icon: Icon(reveal ? Icons.visibility_off : Icons.visibility),
            label: Text(reveal ? 'Hide code' : 'Show code'),
          ),
          gap,
          ActionButton('Done', () async => context.pop(false)),
        ] else ...[
          Text(
            widget.reset ? 'Recover your account' : 'Create a recovery code',
            style: t.textTheme.headlineSmall,
          ),
          gap,
          Text(
            widget.reset
                ? 'Use your saved recovery code and a fresh authenticator code. Changing your passphrase signs you out on every device.'
                : 'A recovery code lasts 30 days and works once. Creating a new one replaces the previous code. Use a fresh authenticator code after sign-in.',
          ),
          gap,
          Form(
            key: form,
            child: Column(
              children: [
                if (widget.reset) ...[
                  input('user', 'Username', limit: 32),
                  input('recovery', 'Recovery code', secret: true, limit: 43),
                ],
                input(
                  'password',
                  widget.reset ? 'New passphrase' : 'Current passphrase',
                  secret: true,
                ),
                if (widget.reset)
                  input('repeat', 'Repeat passphrase', secret: true),
                input('otp', 'Authenticator code', limit: 6),
              ],
            ),
          ),
          ActionButton(
            widget.reset ? 'Change passphrase' : 'Create recovery code',
            submit,
          ),
        ],
      ]),
    );
  }
}
