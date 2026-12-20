import 'package:material_ui/material_ui.dart';

import '../core/service.dart';

class RoomPhoto extends StatelessWidget {
  final Json item;
  const RoomPhoto(this.item, {super.key});
  @override
  Widget build(BuildContext context) {
    final url = item['photo'] as String;
    const empty = Center(
      child: Icon(
        Icons.bed_outlined,
        size: 52,
        semanticLabel: 'No photograph available',
      ),
    );
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: AspectRatio(
        aspectRatio: url.isEmpty ? 3 : 1.75,
        child: ColoredBox(
          color: Theme.of(context).colorScheme.secondaryContainer,
          child: url.isEmpty
              ? empty
              : Image.network(
                  url,
                  fit: BoxFit.cover,
                  cacheWidth: 1080,
                  semanticLabel: '${item['title']} • ${item['room']}',
                  errorBuilder: (_, _, _) => empty,
                ),
        ),
      ),
    );
  }
}
