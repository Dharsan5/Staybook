import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/service.dart';
import 'gallery.dart';
import 'trip_filters.dart';
import 'closures.dart';
import 'reservation.dart' show iso, indianDay;
import '../core/design.dart';

class Account extends ConsumerStatefulWidget {
  const Account({super.key});
  @override
  ConsumerState<Account> createState() => _AccountState();
}

class _AccountState extends ConsumerState<Account> {
  final values = <String, String>{};
  Json? setup;
  late final api = ref.read(service);
  int reset = 0;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Account')),
    body: ListenableBuilder(
      listenable: api,
      builder: (_, _) => PageBody(
        api.signedIn
            ? [
                Text(
                  'Signed in',
                  style: Theme.of(context).textTheme.headlineSmall,
                ),
                gap,
                ListTile(
                  leading: const Icon(Icons.holiday_village_outlined),
                  title: const Text('Host a room'),
                  onTap: () => context.push('/host'),
                ),
                ListTile(
                  leading: const Icon(Icons.notifications_outlined),
                  title: const Text('Updates'),
                  onTap: () => showModalBottomSheet<void>(
                    context: context,
                    useSafeArea: true,
                    showDragHandle: true,
                    builder: (_) => Updates(api),
                  ),
                ),
                ListTile(
                  leading: const Icon(Icons.shield_outlined),
                  title: const Text('Account security'),
                  subtitle: const Text('Create a recovery code'),
                  onTap: () => context.push('/security'),
                ),
                ListTile(
                  leading: const Icon(Icons.devices_outlined),
                  title: const Text('Sign out everywhere'),
                  onTap: () async {
                    final ok = await showDialog<bool>(
                      context: context,
                      builder: (c) => AlertDialog(
                        title: const Text('Sign out on all devices?'),
                        content: const Text(
                          'You will need your passphrase and authenticator to sign in again.',
                        ),
                        actions: [
                          TextButton(
                            onPressed: () => Navigator.pop(c, false),
                            child: const Text('Cancel'),
                          ),
                          TextButton(
                            onPressed: () => Navigator.pop(c, true),
                            child: const Text('Sign out'),
                          ),
                        ],
                      ),
                    );
                    if (ok != true || !context.mounted) return;
                    try {
                      await api.call('revoke');
                      await api.signOut(remote: false);
                      if (context.mounted) context.pop();
                    } catch (e) {
                      if (context.mounted) message(context, errorText(e));
                    }
                  },
                ),
                ListTile(
                  leading: const Icon(Icons.manage_accounts_outlined),
                  title: const Text('Profile, privacy & support'),
                  onTap: () => context.push('/profile'),
                ),
                gap,
                ActionButton('Sign out', () async {
                  await api.signOut();
                  if (context.mounted) context.pop();
                }),
              ]
            : [
                Text(
                  setup == null ? 'Welcome back' : 'Create an account',
                  style: Theme.of(context).textTheme.headlineSmall,
                ),
                gap,
                if (setup != null) ...[
                  const Text(
                    'Add this private setup key to an authenticator app within five minutes. Do not share it.',
                  ),
                  SelectableText(setup!['secret']),
                  gap,
                ],
                for (final key in ['user', 'password', 'otp']) ...[
                  TextField(
                    key: ValueKey('$key$reset'),
                    onChanged: (v) => values[key] = v,
                    obscureText: key == 'password',
                    enableSuggestions: false,
                    autocorrect: false,
                    maxLength: key == 'otp'
                        ? 6
                        : key == 'user'
                        ? 32
                        : 128,
                    keyboardType: key == 'otp'
                        ? TextInputType.number
                        : TextInputType.text,
                    decoration: InputDecoration(
                      labelText: {
                        'user': 'Username',
                        'password': 'Passphrase',
                        'otp': 'Authenticator code',
                      }[key],
                      helperText: setup != null && key == 'password'
                          ? '16–128 characters'
                          : null,
                    ),
                  ),
                  gap,
                ],
                ActionButton(
                  setup == null ? 'Sign in' : 'Verify and register',
                  () async {
                    if ((values['otp'] ?? '').length != 6 ||
                        values.length != 3) {
                      throw const Problem(
                        'Complete all fields with a six-digit code.',
                      );
                    }
                    if (setup == null) {
                      await api.login(values);
                      if (context.mounted) context.pop();
                    } else {
                      await api.call('register', {
                        ...values,
                        'id': setup!['id'],
                      });
                      if (context.mounted) {
                        setState(() {
                          setup = null;
                          values.clear();
                          reset++;
                        });
                        message(
                          context,
                          'Registered. Sign in with the next code.',
                        );
                      }
                    }
                  },
                ),
                if (setup == null)
                  TextButton(
                    onPressed: () async {
                      if (await context.push<bool>('/reset') == true &&
                          mounted) {
                        setState(() {
                          reset++;
                          values.clear();
                        });
                      }
                    },
                    child: const Text('Forgot passphrase?'),
                  ),
                TextButton(
                  onPressed: () async {
                    try {
                      final next = setup == null
                          ? await api.call('enroll')
                          : null;
                      if (mounted) setState(() => setup = next);
                    } catch (e) {
                      if (context.mounted) message(context, errorText(e));
                    }
                  },
                  child: Text(
                    setup == null ? 'Create account' : 'Return to sign in',
                  ),
                ),
              ],
      ),
    ),
  );
}

class BookingSummary extends StatelessWidget {
  const BookingSummary(this.data, {super.key});
  final Json data;
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(
        color: theme.colorScheme.secondaryContainer,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Padding(
        padding: inset,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              "Confirmed stays · ${data['confirmed']}",
              style: theme.textTheme.titleMedium,
            ),
            Text(money(data['gross']), style: theme.textTheme.headlineSmall),
            gap,
            Text("Pay at property · ${money(data['atProperty'])}"),
            if (data['sandbox'] > 0)
              Text("Test captures · ${money(data['sandbox'])}"),
            if (data['refundCount'] > 0)
              Text("Test refunds due · ${money(data['refundDue'])}"),
            const SizedBox(height: 8),
            Text(
              'All-time booking value. Payments at the property are unverified.',
              style: theme.textTheme.bodySmall,
            ),
          ],
        ),
      ),
    );
  }
}

class Host extends ConsumerStatefulWidget {
  const Host({super.key});
  @override
  ConsumerState<Host> createState() => _HostState();
}

class _HostState extends ConsumerState<Host> {
  late final api = ref.read(service);
  final fields = <String, String>{};
  int revision = 0;
  final amenities = <String, String>{};
  final photos = <String, String>{};
  final prices = <String, String>{};
  Future<Json> fetch() => api.call('mine');
  late var data = fetch();
  void reload() {
    if (mounted) {
      setState(() {
        prices.clear();
        photos.clear();
        amenities.clear();
        data = fetch();
      });
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Host workspace')),
    body: FutureBuilder(
      future: data,
      builder: (_, snapshot) {
        if (snapshot.hasError) {
          return Notice(errorText(snapshot.error), retry: reload);
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final listings = (snapshot.data!['items'] as List).cast<Json>();
        return PageBody([
          Text(
            'Nightly rooms',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          const Text(
            'Only submit dedicated rooms outside your monthly PG inventory. Quote the whole room including taxes.',
          ),
          if (snapshot.data!['summary'] case final Json summary
              when listings.isNotEmpty) ...[
            gap,
            BookingSummary(summary),
          ],
          for (final l in listings) ...[
            gap,
            Text("${l['title']} · ${l['room']} · ${l['state']}"),
            Text(money(l['rate'])),
            if (l['state'] != 'rejected') ...[
              gap,
              OutlinedButton.icon(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(builder: (_) => RoomClosures(api, l)),
                ),
                icon: const Icon(Icons.calendar_month_outlined),
                label: const Text('Room availability'),
              ),
              gap,
            ],
            if (l['state'] == 'paused') ...[
              TextFormField(
                key: ValueKey('amenities-${l['id']}'),
                initialValue: l['amenities'],
                maxLength: 160,
                decoration: const InputDecoration(labelText: 'Amenities'),
                onChanged: (v) => amenities[l['id']] = v.trim(),
              ),
              gap,
            ],
            if (l['state'] == 'paused')
              TextField(
                key: ValueKey(l['id']),
                keyboardType: TextInputType.number,
                decoration: const InputDecoration(
                  labelText: 'New nightly price in rupees (optional)',
                ),
                onChanged: (v) => prices[l['id']] = v.trim(),
              ),
            if (l['state'] == 'paused')
              PhotoEditor(
                key: ValueKey('photos-${l['id']}'),
                room: l,
                changed: (v) => photos[l['id']] = v,
              ),
            if (l['state'] != 'rejected')
              ActionButton(
                l['state'] == 'paused'
                    ? 'Submit for review'
                    : 'Pause new bookings',
                () async {
                  await api.call('manage', {
                    'id': l['id'],
                    'rate':
                        l['state'] == 'paused' &&
                            (prices[l['id']] ?? '').isNotEmpty
                        ? (int.tryParse(prices[l['id']]!) ?? 0) * 100
                        : l['rate'],
                    'paused': l['state'] != 'paused',
                    if (amenities.containsKey(l['id']))
                      'amenities': amenities[l['id']],
                    if (photos.containsKey(l['id']))
                      ...photoFields(photos[l['id']]!),
                  });
                  reload();
                },
              ),
          ],
          ExpansionTile(
            title: const Text('Add a room'),
            children: [
              for (final entry in {
                'title': 'Property name',
                'city': 'City',
                'room': 'Unique room name',
                'amenities': 'Amenities, separated by commas',
                'capacity': 'Guests (1–12)',
                'rate': 'Nightly price in whole rupees',
              }.entries) ...[
                TextField(
                  key: ValueKey('${entry.key}$revision'),
                  onChanged: (v) => fields[entry.key] = v.trim(),
                  decoration: InputDecoration(labelText: entry.value),
                ),
                gap,
              ],
              PhotoEditor(
                key: ValueKey('cover-$revision'),
                changed: (v) => fields['photo'] = v,
              ),
              gap,
              ActionButton('Submit for approval', () async {
                await api.call('submit', {
                  ...fields,
                  ...photoFields(fields['photo'] ?? ''),
                  'capacity': int.tryParse(fields['capacity'] ?? ''),
                  'rate': (int.tryParse(fields['rate'] ?? '') ?? 0) * 100,
                });
                fields.clear();
                revision++;
                reload();
              }),
              gap,
            ],
          ),
          gap,
          Text('Reservations', style: Theme.of(context).textTheme.titleLarge),
          Arrivals(api),
        ]);
      },
    ),
  );
}

class Updates extends StatefulWidget {
  final StayService api;
  const Updates(this.api, {super.key});
  @override
  State<Updates> createState() => _UpdatesState();
}

class _UpdatesState extends State<Updates> {
  late Future<Json> feed = widget.api.call('notifications');
  static const titles = {
    'published': 'Room approved',
    'rejected': 'Room declined',
    'confirmed': 'Stay confirmed',
    'cancelled': 'Stay cancelled',
    'captured': 'Test payment verified',
    'refund_due': 'Test refund due',
    'refunded': 'Test refund processed',
    'arrival_reminder': 'Check-in reminder',
    'departure_reminder': 'Checkout reminder',
    'invited': 'Stay completed',
    'rating_published': 'Guest rating published',
  };
  @override
  Widget build(BuildContext context) => SafeArea(
    child: FutureBuilder(
      future: feed,
      builder: (_, s) {
        if (s.hasError) {
          return Notice(
            errorText(s.error),
            retry: () => setState(() {
              feed = widget.api.call('notifications');
            }),
          );
        }
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final items = (s.data!['items'] as List).cast<Json>();
        if (items.isEmpty) return const Notice('No updates yet.');
        return ListView.builder(
          itemCount: items.length,
          itemBuilder: (_, i) {
            final m = items[i];
            final date = DateTime.fromMillisecondsSinceEpoch(
              int.parse(m['happened'].toString()),
            ).toUtc().add(const Duration(hours: 5, minutes: 30));
            return ListTile(
              title: Text(titles[m['action']] ?? 'Stay updated'),
              subtitle: Text(
                "${m['title']} · ${m['room']} · ${m['scheduled'] ?? iso(date)}",
              ),
            );
          },
        );
      },
    ),
  );
}

class Arrivals extends StatefulWidget {
  const Arrivals(this.api, {super.key});
  final StayService api;
  @override
  State<Arrivals> createState() => _ArrivalsState();
}

class _ArrivalsState extends State<Arrivals> {
  StayService get api => widget.api;
  String group = 'all';
  List<Json> trips = [];
  Json? cursor;
  String? error;
  bool loading = false;
  int version = 0;
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load({bool next = false}) async {
    if (!mounted) return;
    final request = ++version;
    setState(() {
      if (!next) {
        trips = [];
        cursor = null;
      }
      loading = true;
      error = null;
    });
    try {
      final data = await api.call('arrivals', {
        'filter': group,
        'cursor': cursor,
      });
      if (!mounted || request != version) return;
      trips = [...trips, ...(data['items'] as List).cast<Json>()];
      cursor = data['next'] as Json?;
    } catch (e) {
      if (request == version) error = errorText(e);
    } finally {
      if (mounted && request == version) setState(() => loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      gap,
      TripFilters(
        selected: group,
        onChange: (v) {
          group = v;
          load();
        },
      ),
      if (trips.isEmpty && !loading && error == null)
        Notice(
          group == 'all'
              ? 'No reservations yet.'
              : 'No reservations in this group.',
        ),
      for (final b in trips) ...[
        ListTile(
          title: Text("${b['room']} · ${b['status']}"),
          subtitle: Text(
            "${b['arrival']} to ${b['departure']}\n${b['guests']} guests · ${money(b['payable'])}\n${b['id']}",
          ),
        ),
        if (b['status'] == 'confirmed' &&
            b['feedback'] == null &&
            b['departure'].compareTo(iso(indianDay())) <= 0)
          ActionButton('Verify completed stay', () async {
            if (await showDialog<bool>(
                  context: context,
                  builder: (c) => AlertDialog(
                    title: const Text('Did the guest stay?'),
                    content: const Text(
                      'Confirm only after departure. This invites a guest rating.',
                    ),
                    actions: [
                      TextButton(
                        onPressed: () => Navigator.pop(c, false),
                        child: const Text('Go back'),
                      ),
                      TextButton(
                        onPressed: () => Navigator.pop(c, true),
                        child: const Text('Confirm'),
                      ),
                    ],
                  ),
                ) ==
                true) {
              if (!mounted) return;
              await api.call('complete', {'id': b['id']});
              load();
            }
          }),
      ],

      if (loading)
        const LinearProgressIndicator(semanticsLabel: 'Loading reservations')
      else if (error != null)
        Notice(error!, retry: () => load(next: cursor != null))
      else if (cursor != null)
        ActionButton('More reservations', () => load(next: true)),
    ],
  );
}
