import 'package:material_ui/material_ui.dart';

import '../core/design.dart';
import '../core/service.dart';
import 'photo.dart';

class RoomGallery extends StatefulWidget {
  const RoomGallery(this.room, {super.key});
  final Json room;

  @override
  State<RoomGallery> createState() => _RoomGalleryState();
}

class _RoomGalleryState extends State<RoomGallery> {
  final pages = PageController();
  int index = 0;
  @override
  void dispose() {
    pages.dispose();
    super.dispose();
  }

  void show(int next) {
    if (MediaQuery.disableAnimationsOf(context)) {
      pages.jumpToPage(next);
    } else {
      pages.animateToPage(next, duration: motion, curve: Curves.easeOut);
    }
  }

  void expand(String url, String label) {
    showDialog<void>(
      context: context,
      useSafeArea: false,
      builder: (context) => Dialog.fullscreen(
        child: Scaffold(
          appBar: AppBar(title: Text(label), leading: const CloseButton()),
          body: SafeArea(
            child: InteractiveViewer(
              maxScale: 4,
              child: SizedBox.expand(
                child: Image.network(
                  url,
                  fit: BoxFit.contain,
                  cacheWidth: 1600,
                  semanticLabel: widget.room['room'],
                  errorBuilder: (_, _, _) =>
                      const Center(child: Text('Photo unavailable')),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final room = widget.room;
    final photos = <String>[
      room['photo'],
      ...?(room['gallery'] as List?)?.cast<String>(),
    ]..removeWhere((url) => url.isEmpty);
    if (photos.isEmpty) return RoomPhoto(room);
    return Column(
      children: [
        AspectRatio(
          aspectRatio: 1.75,
          child: PageView.builder(
            controller: pages,
            allowImplicitScrolling: true,
            itemCount: photos.length,
            onPageChanged: (i) => setState(() => index = i),
            itemBuilder: (_, i) {
              final label = 'Photo ${i + 1} of ${photos.length}';
              return Semantics(
                button: true,
                label: 'Enlarge $label',
                child: GestureDetector(
                  onTap: () => expand(photos[i], label),
                  child: RoomPhoto({...room, 'photo': photos[i]}),
                ),
              );
            },
          ),
        ),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            if (photos.length > 1)
              IconButton(
                tooltip: 'Previous photo',
                onPressed: index == 0 ? null : () => show(index - 1),
                icon: const Icon(Icons.chevron_left),
              ),
            Flexible(
              child: Text(
                '${index + 1} / ${photos.length}',
                textAlign: TextAlign.center,
              ),
            ),
            if (photos.length > 1)
              IconButton(
                tooltip: 'Next photo',
                onPressed: index == photos.length - 1
                    ? null
                    : () => show(index + 1),
                icon: const Icon(Icons.chevron_right),
              ),
            IconButton(
              tooltip: 'Enlarge photo',
              onPressed: () => expand(
                photos[index],
                'Photo ${index + 1} of ${photos.length}',
              ),
              icon: const Icon(Icons.fullscreen),
            ),
          ],
        ),
      ],
    );
  }
}

Json photoFields(String value) {
  final urls = value
      .split('\n')
      .map((e) => e.trim())
      .where((e) => e.isNotEmpty)
      .toList();
  if (urls.length > 4 || urls.toSet().length != urls.length) {
    throw const Problem('Use up to four different photo links.');
  }
  return {'photo': urls.firstOrNull ?? '', 'gallery': urls.skip(1).toList()};
}

class PhotoEditor extends StatelessWidget {
  const PhotoEditor({super.key, required this.changed, this.room});
  final Json? room;
  final ValueChanged<String> changed;

  @override
  Widget build(BuildContext context) => TextFormField(
    initialValue: [
      room?['photo'] ?? '',
      ...?room?['gallery'] as List?,
    ].join('\n'),
    onChanged: changed,
    minLines: 2,
    maxLines: 5,
    autocorrect: false,
    enableSuggestions: false,
    keyboardType: TextInputType.multiline,
    decoration: const InputDecoration(
      labelText: 'Photo links (optional)',
      helperText:
          'Up to 4 approved HTTPS links, one per line. The first is the cover.',
      helperMaxLines: 4,
    ),
  );
}
