import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';

import '../core/design.dart';
import '../core/service.dart';
import 'reservation.dart' show indianDay, iso;

class Filters {
  final DateTimeRange? dates;
  final int? maxRate;
  const Filters({this.dates, this.maxRate});
  bool get active => maxRate != null || dates != null;
  Json get params => {
    if (maxRate != null) 'maxRate': maxRate,
    if (dates != null) ...{
      'arrival': iso(dates!.start),
      'departure': iso(dates!.end),
    },
  };
  String get summary => [
    if (dates != null) formatRange(dates!),
    if (maxRate != null) 'Up to ${money(maxRate!)} a night',
  ].join(' · ');
}

String formatRange(DateTimeRange dates) {
  final fmt = DateFormat('d MMM');
  return '${fmt.format(dates.start)} – ${fmt.format(dates.end)}';
}

class FilterSheet extends StatefulWidget {
  final Filters initial;
  const FilterSheet(this.initial, {super.key});
  @override
  State<FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<FilterSheet> {
  late DateTimeRange? dates = widget.initial.dates;
  late final budget = TextEditingController(
    text: widget.initial.maxRate == null
        ? ''
        : (widget.initial.maxRate! ~/ 100).toString(),
  );
  String? error;
  @override
  void dispose() {
    budget.dispose();
    super.dispose();
  }

  Future<void> pick() async {
    FocusScope.of(context).unfocus();
    final start = indianDay();
    final result = await showDateRangePicker(
      context: context,
      firstDate: start,
      lastDate: DateTime(start.year, start.month, start.day + 395),
      initialDateRange: dates != null && dates!.start.isBefore(start)
          ? null
          : dates,
    );
    if (mounted && result != null) {
      setState(() {
        dates = result;
        error = null;
      });
    }
  }

  Future<void> apply() async {
    final value = int.tryParse(budget.text.trim());
    if (budget.text.isNotEmpty &&
        (value == null || value < 1 || value > 1000000)) {
      setState(() => error = 'Enter a whole amount from 1 to 10,00,000.');
      return;
    }
    if (dates != null) {
      DateTime utc(DateTime d) => DateTime.utc(d.year, d.month, d.day);
      final count = utc(dates!.end).difference(utc(dates!.start)).inDays;
      if (count < 1 ||
          count > 30 ||
          utc(dates!.start).difference(utc(indianDay())).inDays > 365) {
        setState(
          () => error = 'Choose 1–30 nights starting within the next year.',
        );
        return;
      }
    }
    Navigator.pop(
      context,
      Filters(dates: dates, maxRate: value == null ? null : value * 100),
    );
  }

  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    padding: EdgeInsets.fromLTRB(
      20,
      0,
      20,
      24 + MediaQuery.viewInsetsOf(context).bottom,
    ),
    child: SafeArea(
      top: false,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Narrow your search',
            style: Theme.of(context).textTheme.headlineSmall,
          ),
          gap,
          const Text('Stay dates · India time'),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: pick,
            icon: const Icon(Icons.date_range_outlined),
            label: Text(dates == null ? 'Any dates' : formatRange(dates!)),
          ),
          if (dates != null)
            TextButton(
              onPressed: () => setState(() => dates = null),
              child: const Text('Remove dates'),
            ),
          gap,
          TextField(
            controller: budget,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(
              prefixText: '₹ ',
              labelText: 'Maximum per night',
              helperText: 'Whole rupees, including taxes',
            ),
          ),
          if (error != null)
            Semantics(
              liveRegion: true,
              child: Text(
                error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          gap,
          ActionButton('Show stays', apply),
          TextButton(
            onPressed: () => Navigator.pop(context, const Filters()),
            child: const Text('Reset filters'),
          ),
        ],
      ),
    ),
  );
}
