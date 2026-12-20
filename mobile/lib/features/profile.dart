import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../core/design.dart';
import '../core/service.dart';

class Profile extends ConsumerStatefulWidget {
  const Profile({super.key});
  @override
  ConsumerState<Profile> createState() => _ProfileState();
}

class _ProfileState extends ConsumerState<Profile> {
  late final api = ref.read(service);
  late Future<Json> inbox = api.call('inbox');
  final draft = TextEditingController();
  String topic = 'booking';
  String? nickname;
  void refresh() {
    if (!mounted) return;
    setState(() {
      inbox = api.call('inbox');
    });
  }

  @override
  void dispose() {
    draft.dispose();
    super.dispose();
  }

  Future<void> requestReview() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Request account deletion?'),
        content: const Text(
          'An operator will review your request. Your account, bookings and PG records stay active. You can withdraw the request while it is open.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Go back'),
          ),
          ActionButton('Request review', () async {
            await api.call('contact', {
              'topic': 'deletion',
              'message': 'Request account deletion',
            });
            if (ctx.mounted) Navigator.pop(ctx, true);
          }),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    if (mounted) {
      message(context, 'Request sent for review.');
      refresh();
    }
  }

  Widget history(Json item) {
    final date = DateTime.fromMillisecondsSinceEpoch(
      item['created'],
      isUtc: true,
    ).add(const Duration(hours: 5, minutes: 30));
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            "${item['topic'].toString().toUpperCase()} · ${item['state']}",
            style: Theme.of(context).textTheme.titleMedium,
          ),
          Text(MaterialLocalizations.of(context).formatMediumDate(date)),
          const SizedBox(height: 8),
          Text(item['message']),
          if (item['response'] != null) ...[
            gap,
            Text(
              'Staybook support',
              style: Theme.of(context).textTheme.labelLarge,
            ),
            Text(item['response']),
          ],
          const SizedBox(height: 12),
          if (item['state'] == 'open')
            ActionButton('Withdraw request', () async {
              await api.call('withdraw', {'id': item['id']});
              refresh();
            }),
          const Divider(),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Your account'),
        actions: [
          IconButton(
            tooltip: 'Refresh requests',
            onPressed: refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: FutureBuilder<Json>(
        future: inbox,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snapshot.hasError) {
            return Notice(errorText(snapshot.error), retry: refresh);
          }
          final data = snapshot.data!;
          final requests = (data['items'] as List).cast<Json>();
          final deleting = requests.any(
            (r) => r['topic'] == 'deletion' && r['state'] == 'open',
          );
          return PageBody([
            Text(data['handle'], style: t.textTheme.headlineSmall),
            gap,
            TextFormField(
              initialValue: nickname ?? data['nickname'],
              maxLength: 40,
              decoration: const InputDecoration(
                labelText: 'Private display name',
                helperText: 'Leave blank to remove it.',
              ),
              onChanged: (text) => nickname = text,
            ),
            gap,
            Align(
              alignment: Alignment.centerLeft,
              child: ActionButton('Save name', () async {
                await api.call('profile', {
                  'nickname': nickname?.trim() ?? data['nickname'],
                });
                if (context.mounted) {
                  message(context, 'Display name saved.');
                  nickname = null;
                  refresh();
                }
              }),
            ),
            gap,
            Text('Privacy', style: t.textTheme.titleLarge),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Remember searches'),
              subtitle: const Text(
                'Keep recent searches and results in memory for this session. Turning this off clears both.',
              ),
              value: api.rememberSearches,
              onChanged: (v) => setState(() => api.setHistory(v)),
            ),
            gap,
            Text('Support', style: t.textTheme.titleLarge),
            gap,
            DropdownButtonFormField<String>(
              initialValue: topic,
              decoration: const InputDecoration(labelText: 'Topic'),
              items: const [
                DropdownMenuItem(value: 'booking', child: Text('Booking')),
                DropdownMenuItem(value: 'payment', child: Text('Payment')),
                DropdownMenuItem(value: 'account', child: Text('Account')),
              ],
              onChanged: (v) {
                if (v != null) setState(() => topic = v);
              },
            ),
            gap,
            TextField(
              controller: draft,
              minLines: 3,
              maxLines: 6,
              maxLength: 400,
              decoration: const InputDecoration(
                labelText: 'How can we help?',
                helperText: 'Private to you and support. Omit passwords, codes and payment details.',
                helperMaxLines: 6,
              ),
            ),
            gap,
            ActionButton('Send request', () async {
              if (draft.text.trim().length < 5) {
                throw const Problem(
                  'Describe your issue in at least five characters.',
                );
              }
              FocusScope.of(context).unfocus();
              await api.call('contact', {
                'topic': topic,
                'message': draft.text.trim(),
              });
              if (context.mounted) {
                draft.clear();
                message(context, 'Request sent. Check here for a reply.');
                refresh();
              }
            }),
            gap,
            Text('Your requests', style: t.textTheme.titleLarge),
            if (requests.isEmpty) const Notice('No requests yet.'),
            for (final item in requests) history(item),
            gap,
            if (!deleting)
              OutlinedButton(
                onPressed: requestReview,
                child: const Text('Request account deletion'),
              )
            else
              const Text(
                'Your account deletion request is open. Your account is still active.',
              ),
            gap,
          ]);
        },
      ),
    );
  }
}
