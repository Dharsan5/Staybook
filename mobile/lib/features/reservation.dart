import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:uuid/uuid.dart';

import '../core/design.dart';
import '../core/service.dart';
import 'gallery.dart';
import 'checkout.dart';

import 'package:flutter/foundation.dart' show kDebugMode;

DateTime indianDay() {
  final t = DateTime.now().toUtc().add(const Duration(hours: 5, minutes: 30));
  return DateTime(t.year, t.month, t.day);
}

String iso(DateTime d) => DateFormat('yyyy-MM-dd').format(d);
const terms =
    'Pay the full amount at the property. Free cancellation before the arrival date, India time. No prepayment or refund is involved.';

class Reservation extends ConsumerStatefulWidget {
  final Json room;
  const Reservation(this.room, {super.key});
  @override
  ConsumerState<Reservation> createState() => _ReservationState();
}

class _ReservationState extends ConsumerState<Reservation> {
  late final api = ref.read(service);
  late int count = (widget.room['guests'] as int).clamp(
    1,
    widget.room['capacity'] as int,
  );
  late DateTimeRange? dates = widget.room['arrival'] == null
      ? null
      : DateTimeRange(
          start: DateTime.parse(widget.room['arrival']),
          end: DateTime.parse(widget.room['departure']),
        );
  Json? quote, held;
  bool saved = false, saving = false, busy = false;
  String? request;
  Json get params => {
    'id': widget.room['id'],
    'arrival': iso(dates!.start),
    'departure': iso(dates!.end),
    'guests': count,
  };
  @override
  void initState() {
    super.initState();
    checkSaved();
  }

  Future<void> checkSaved() async {
    if (!api.signedIn) return;
    setState(() => saving = true);
    try {
      final result = await api.call('saved');
      if (mounted) {
        saved = (result['items'] as List).any(
          (e) => e['id'] == widget.room['id'],
        );
      }
    } catch (e) {
      if (mounted) message(context, errorText(e));
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Future<void> favorite() async {
    if (!api.signedIn) {
      await context.push('/account');
      if (mounted) await checkSaved();
      return;
    }
    setState(() => saving = true);
    try {
      await api.call('favorite', {'id': widget.room['id'], 'saved': !saved});
      saved = !saved;
      HapticFeedback.selectionClick();
    } catch (e) {
      if (mounted) message(context, errorText(e));
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  Future<void> pick() async {
    final now = indianDay();
    final result = await showDateRangePicker(
      context: context,
      firstDate: now,
      lastDate: DateTime(now.year, now.month, now.day + 395),
      initialDateRange: dates != null && dates!.start.isBefore(now)
          ? null
          : dates,
      helpText: 'Arrival and departure',
    );
    if (result != null && mounted) {
      setState(() {
        dates = result;
        quote = null;
        request = null;
      });
    }
  }

  String get holdLabel {
    final deadline = DateTime.utc(
      dates!.start.year,
      dates!.start.month,
      dates!.start.day + 1,
    ).subtract(const Duration(hours: 5, minutes: 30));
    if (deadline.millisecondsSinceEpoch - api.nowMs < 600000)
      return 'Hold until midnight IST';
    return 'Hold for 10 minutes';
  }

  Future<void> proceed() async {
    setState(() => busy = true);
    try {
      if (quote == null) {
        quote = await api.call('quote', params);
        return;
      }
      if (!api.signedIn) {
        await context.push('/account');
        return;
      }
      request ??= const Uuid().v4();
      final response = await api.call('hold', {
        ...params,
        'rate': quote!['rate'],
        'request': request,
      });
      if (response['status'] != 'held') {
        if (mounted) context.pop(true);
        return;
      }
      held = response;
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final room = widget.room, t = Theme.of(context);
    final frozen = busy || held != null;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Your stay'),
        actions: [
          IconButton(
            tooltip: saved ? 'Remove from saved' : 'Save place',
            onPressed: saving ? null : favorite,
            icon: AnimatedSwitcher(
              duration: MediaQuery.disableAnimationsOf(context)
                  ? Duration.zero
                  : motion,
              switchInCurve: Curves.easeOut,
              child: Icon(
                saved ? Icons.favorite : Icons.favorite_border,
                key: ValueKey(saved),
              ),
            ),
          ),
        ],
      ),
      body: PageBody([
        RoomGallery(room),
        gap,
        Text(room['title'], style: t.textTheme.headlineSmall),
        Text("${room['city']} · ${room['room']}"),
        gap,
        Text(room['amenities']),
        Text(
          "${money(room['rate'])} per night",
          style: t.textTheme.titleMedium,
        ),
        gap,
        OutlinedButton.icon(
          onPressed: frozen ? null : pick,
          icon: const Icon(Icons.date_range),
          label: Text(
            dates == null
                ? 'Choose dates'
                : "${iso(dates!.start)} to ${iso(dates!.end)}",
          ),
        ),
        Row(
          children: [
            Expanded(child: Text('$count guest${count == 1 ? '' : 's'}')),
            IconButton(
              tooltip: 'Fewer guests',
              onPressed: frozen || count == 1
                  ? null
                  : () => setState(() {
                      count--;
                      quote = null;
                      request = null;
                    }),
              icon: const Icon(Icons.remove_circle_outline),
            ),
            IconButton(
              tooltip: 'More guests',
              onPressed: frozen || count == room['capacity']
                  ? null
                  : () => setState(() {
                      count++;
                      quote = null;
                      request = null;
                    }),
              icon: const Icon(Icons.add_circle_outline),
            ),
          ],
        ),
        if (quote != null && held == null) ...[
          const Divider(),
          gap,
          Text("${quote!['nights']} nights × ${money(quote!['rate'])}"),
          const Text('Taxes included · No extra charges'),
          Text(
            "Total ${money(quote!['payable'])}",
            style: t.textTheme.titleLarge,
          ),
          gap,
          const Text(terms),
          gap,
        ],
        if (dates == null)
          const Padding(
            padding: EdgeInsets.only(bottom: 12),
            child: Text('Select 1 to 30 nights to see the total.'),
          ),
        if (held == null)
          ActionButton(
            quote == null
                ? 'Check availability'
                : api.signedIn
                ? holdLabel
                : 'Sign in to reserve',
            dates == null ? null : proceed,
          )
        else ...[
          Trip({
            ...held!,
            'title': room['title'],
            'room': room['room'],
          }, reload: () => context.pop(true)),
          TextButton(
            onPressed: () => context.pop(true),
            child: const Text('Check status in Trips'),
          ),
        ],
      ]),
    );
  }
}

class Trip extends ConsumerStatefulWidget {
  final Json item;
  final VoidCallback reload;
  const Trip(this.item, {super.key, required this.reload});
  @override
  ConsumerState<Trip> createState() => _TripState();
}

class _TripState extends ConsumerState<Trip> with WidgetsBindingObserver {
  Json get item => widget.item;
  VoidCallback get reload => widget.reload;
  Timer? timer;
  bool changing = false;
  int get seconds =>
      (((item['expires'] as int) - ref.read(service).nowMs) / 1000).ceil();
  void resetTimer() {
    timer?.cancel();
    if (item['status'] == 'held' && seconds > 0) {
      timer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (seconds <= 0) t.cancel();
        setState(() {});
      });
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    resetTimer();
  }

  @override
  void didUpdateWidget(Trip oldWidget) {
    super.didUpdateWidget(oldWidget);
    resetTimer();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      resetTimer();
      setState(() {});
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final status = item['status'];
    final remaining = status == 'held' ? seconds : 0;
    final elapsed = status == 'held' && remaining <= 0;
    final held = status == 'held' && !elapsed;
    final duration =
        '${remaining ~/ 60}:${(remaining % 60).toString().padLeft(2, '0')}';
    Future<void> act(String action) async {
      if (action == 'cancel' &&
          await showDialog<bool>(
                context: context,
                builder: (c) => AlertDialog(
                  title: const Text('Cancel this stay?'),
                  content: const Text('This releases the room immediately.'),
                  actions: [
                    TextButton(
                      onPressed: () => Navigator.pop(c, false),
                      child: const Text('Keep stay'),
                    ),
                    TextButton(
                      onPressed: () => Navigator.pop(c, true),
                      child: const Text('Cancel stay'),
                    ),
                  ],
                ),
              ) !=
              true) {
        return;
      }
      if (!mounted || changing) return;
      setState(() => changing = true);
      try {
        final r = await ref.read(service).call(action, {'id': item['id']});
        if (!context.mounted) return;
        message(
          context,
          r['status'] == 'confirmed'
              ? 'Stay confirmed. Pay at the property.'
              : 'Stay cancelled.',
        );
        reload();
      } finally {
        if (mounted) setState(() => changing = false);
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          "${item['title']} · ${item['room']}",
          style: Theme.of(context).textTheme.titleMedium,
        ),
        Text(
          "${item['arrival']} to ${item['departure']} · ${item['guests']} guests",
        ),
        Text(
          "${money(item['payable'])} · ${held
              ? 'Held until ${DateFormat('HH:mm').format(DateTime.fromMillisecondsSinceEpoch(item['expires']).toUtc().add(const Duration(hours: 5, minutes: 30)))} IST'
              : elapsed
              ? 'Hold time ended'
              : status}",
        ),
        SelectableText("Reference ${item['id']}"),
        if (elapsed) ...[
          const Text(
            'Refresh Trips to check your reservation before booking again.',
          ),
          OutlinedButton(
            onPressed: changing ? null : reload,
            child: const Text('Refresh status'),
          ),
        ],
        if (held) ...[
          gap,
          Text(
            'Time left · $duration',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          if (item['checkout'] != true) const Text(terms),
          gap,
          if (item['checkout'] != true)
            ActionButton(
              'Confirm and pay at property',
              changing ? null : () => act('confirm'),
            ),
          if (item['checkout'] == true)
            const Text('Test order pending. Refresh Trips to check payment.'),
          if (kDebugMode && item['sandbox'] == true) ...[
            gap,
            SandboxCheckout(item['id'], reload),
          ],
        ],
        if (item['payment'] != null)
          Text("Sandbox payment: ${item['payment']}")
        else if (status == 'confirmed')
          const Text('Pay at property. No online payment.'),
        if (held ||
            status == 'confirmed' &&
                item['arrival'].compareTo(iso(indianDay())) > 0)
          TextButton(
            onPressed: changing
                ? null
                : () => act('cancel').catchError((Object e) {
                    if (context.mounted) message(context, errorText(e));
                  }),
            child: const Text('Cancel stay'),
          ),
        if (item['feedback'] == 'invited')
          OutlinedButton(
            onPressed: () async {
              final stars = await showModalBottomSheet<int>(
                context: context,
                useSafeArea: true,
                builder: (c) => ListView(
                  shrinkWrap: true,
                  children: [
                    const ListTile(
                      title: Text('Rate your stay'),
                      subtitle: Text(
                        'One rating per stay. Approved scores are public.',
                      ),
                    ),
                    for (int n = 1; n <= 5; n++)
                      ListTile(
                        title: Text('$n out of 5'),
                        leading: const Icon(Icons.star_outline),
                        onTap: () => Navigator.pop(c, n),
                      ),
                  ],
                ),
              );
              if (stars == null || !context.mounted) return;
              try {
                await ref.read(service).call('rate', {
                  'id': item['id'],
                  'stars': stars,
                });
                if (context.mounted) reload();
              } catch (e) {
                if (context.mounted) message(context, errorText(e));
              }
            },
            child: const Text('Rate your stay'),
          )
        else if (item['feedback'] != null)
          Text("Rating ${item['feedback']}"),
        const Divider(height: 32),
      ],
    );
  }
}
