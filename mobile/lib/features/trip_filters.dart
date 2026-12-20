import 'package:material_ui/material_ui.dart';

const groups = <String, String>{
  'all': 'All reservations',
  'active': 'Current and upcoming',
  'past': 'Past stays',
  'cancelled': 'Cancelled',
  'expired': 'Expired holds',
};

class TripFilters extends StatelessWidget {
  const TripFilters({
    required this.selected,
    required this.onChange,
    super.key,
  });
  final String selected;
  final ValueChanged<String> onChange;
  @override
  Widget build(BuildContext context) => DropdownButtonFormField<String>(
    key: ValueKey(selected),
    initialValue: selected,
    isExpanded: true,
    decoration: const InputDecoration(
      labelText: 'Show reservations',
      prefixIcon: Icon(Icons.filter_list),
    ),
    items: [
      for (final e in groups.entries)
        DropdownMenuItem(
          value: e.key,
          child: Text(e.value, maxLines: 1, overflow: TextOverflow.ellipsis),
        ),
    ],
    onChanged: (value) {
      if (value != null && value != selected) onChange(value);
    },
  );
}
