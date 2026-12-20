import 'package:material_ui/material_ui.dart';

import '../core/design.dart';
import '../core/service.dart';
import 'filters.dart' show formatRange;
import 'reservation.dart' show indianDay, iso;

class RoomClosures extends StatefulWidget {
  const RoomClosures(this.api, this.room, {super.key});
  final StayService api;
  final Json room;
  @override
  State<RoomClosures> createState() => _RoomClosuresState();
}

class _RoomClosuresState extends State<RoomClosures> {
  late Future<Json> data = load();
  Future<Json> load() => widget.api.call('closures', {'id': widget.room['id']});
  void refresh() {
    setState(() {
      data = load();
    });
  }

  DateTimeRange? dates;
  bool saving = false;
  Future<void> select() async {
    final now = indianDay();
    final range = await showDateRangePicker(
      context: context,
      firstDate: now,
      lastDate: DateTime(now.year, now.month, now.day + 395),
      helpText: 'First night and checkout date',
    );
    if (range == null || !mounted) return;
    final span = DateTime.utc(range.end.year, range.end.month, range.end.day)
        .difference(
          DateTime.utc(range.start.year, range.start.month, range.start.day),
        )
        .inDays;
    if (span < 1 ||
        span > 30 ||
        range.start.isAfter(DateTime(now.year, now.month, now.day + 365))) {
      message(context, 'Select 1–30 nights starting within the next year.');
      return;
    }
    setState(() => dates = range);
  }

  Future<void> change(bool close) async {
    final range = dates;
    if (range == null || saving) return;
    setState(() => saving = true);
    try {
      await widget.api.call(close ? 'block' : 'unblock', {
        'id': widget.room['id'],
        'arrival': iso(range.start),
        'departure': iso(range.end),
      });
      if (!mounted) return;
      dates = null;
      refresh();
      message(
        context,
        close ? 'Nights blocked.' : 'Host restrictions removed.',
      );
    } finally {
      if (mounted) setState(() => saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(widget.room['room'])),
    body: FutureBuilder<Json>(
      future: data,
      builder: (context, s) {
        if (s.hasError) return Notice(errorText(s.error), retry: refresh);
        if (!s.hasData) return const Center(child: CircularProgressIndicator());
        final nights = (s.data!['nights'] as List).cast<String>();
        return PageBody([
          Text(
            'Room availability',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          gap,
          const Text(
            'Select the first night and the date the room can reopen. Existing bookings and holds stay in place.',
          ),
          gap,
          OutlinedButton.icon(
            onPressed: saving ? null : select,
            icon: const Icon(Icons.calendar_month),
            label: Text(dates == null ? 'Choose nights' : formatRange(dates!)),
          ),
          if (dates != null) ...[
            gap,
            ActionButton(
              'Block selected nights',
              saving ? null : () => change(true),
            ),
            if (nights.isNotEmpty) ...[
              gap,
              ActionButton(
                'Reopen selected nights',
                saving ? null : () => change(false),
              ),
            ],
          ],
          gap,
          Text('Blocked by you', style: Theme.of(context).textTheme.titleLarge),
          if (nights.isEmpty) const Notice('No nights blocked.'),
          for (final range in closureRanges(nights))
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.event_busy_outlined),
              title: Text(range),
            ),
        ]);
      },
    ),
  );
}

List<String> closureRanges(List<String> nights) {
  final result = <String>[];
  for (int i = 0; i < nights.length; i++) {
    final first = nights[i];
    while (i + 1 < nights.length &&
        iso(
              DateTime.parse('${nights[i]}T00:00:00Z')
                  .add(const Duration(days: 1)),
            ) ==
            nights[i + 1]) {
      i++;
    }
    result.add(first == nights[i] ? first : '$first through ${nights[i]}');
  }
  return result;
}
