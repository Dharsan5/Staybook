import 'photo.dart';
import 'filters.dart';
import 'trip_filters.dart';
import 'reservation.dart';

import 'dart:async';

import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/service.dart';
import '../core/design.dart';
import '../core/landscape.dart';

class Home extends ConsumerStatefulWidget {
  const Home({super.key});
  @override
  ConsumerState<Home> createState() => _HomeState();
}

class _HomeState extends ConsumerState<Home> with WidgetsBindingObserver {
  Filters filters = const Filters();
  List<String> suggestions = [];
  Future<void> selectFilters() async {
    FocusScope.of(context).unfocus();
    final next = await showModalBottomSheet<Filters>(
      context: context,
      useSafeArea: true,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => FilterSheet(filters),
    );
    if (mounted && next != null) {
      filters = next;
      refresh();
    }
  }

  final query = TextEditingController();
  final scroll = ScrollController();
  int index = 0, guests = 1;
  bool price = false, loading = false, more = false, cached = false;
  String? error;
  List<Json> items = [];
  int page = 0;
  String group = "all";
  Json? tripCursor;
  Timer? debounce;
  CancelToken? cancel;
  late final api = ref.read(service);
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    api.addListener(sessionChanged);
    if (api.ready) refresh();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    api.removeListener(sessionChanged);
    debounce?.cancel();
    cancel?.cancel();
    query.dispose();
    scroll.dispose();
    super.dispose();
  }

  void refresh() => load();
  void sessionChanged() {
    if (!api.signedIn) {
      group = 'all';
      query.clear();
      filters = const Filters();
      suggestions = [];
    }
    refresh();
  }

  Future<void> load({bool next = false}) async {
    debounce?.cancel();
    cancel?.cancel();
    final token = cancel = CancelToken();
    final number = next ? page + 1 : 0;
    setState(() {
      if (!next) {
        items = [];
        suggestions = [];
        more = false;
        cached = false;
      }
      loading = true;
      error = null;
    });
    try {
      if (index != 0 && !api.signedIn) return;
      final r = await api.call(
        ['search', 'saved', 'trips'][index],
        index == 0
            ? {
                ...filters.params,
                'query': query.text.trim(),
                'guests': guests,
                'page': number,
                'sort': price ? 'price' : 'name',
              }
            : index == 2
            ? {'filter': group, 'cursor': next ? tripCursor : null}
            : null,
        token,
      );
      if (!mounted || token.isCancelled) return;
      items = [...items, ...(r['items'] as List).cast<Json>()];
      if (!next && index == 0 && r['suggestions'] is List) {
        suggestions = (r['suggestions'] as List)
            .cast<String>()
            .where((s) => s.toLowerCase() != query.text.trim().toLowerCase())
            .toList();
      }
      tripCursor = r['next'] as Json?;
      more = r['more'] == true && (index != 2 || tripCursor != null);
      cached = cached || r['cached'] == true;
      page = number;
    } catch (e) {
      if (!token.isCancelled) error = errorText(e);
    } finally {
      if (mounted && !token.isCancelled) setState(() => loading = false);
    }
  }

  void search(String text) {
    final s = text.trim();
    if (s.isNotEmpty && api.rememberSearches) {
      api.recent.remove(s);
      api.recent.insert(0, s);
      if (api.recent.length > 4) api.recent.removeLast();
    }
    load();
  }

  void select(int value) {
    index = value;
    if (scroll.hasClients) scroll.jumpTo(0);
    refresh();
  }

  Future<void> open(Json item) async {
    final booked = await context.push<bool>(
      '/room',
      extra: {...item, 'guests': guests, if (index == 0) ...filters.params},
    );
    if (booked == true) group = "all";
    if (mounted) select(booked == true ? 2 : index);
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context);
    final gated = index != 0 && !api.signedIn;
    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Icon(Icons.holiday_village_rounded, color: t.colorScheme.primary),
            const SizedBox(width: 8),
            Flexible(
              child: Text(
                'Staybook',
                style: t.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w900,
                  letterSpacing: -.8,
                ),
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Account',
            onPressed: () => context.push('/account'),
            icon: Icon(
              api.signedIn
                  ? Icons.account_circle
                  : Icons.account_circle_outlined,
            ),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: select,
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.travel_explore),
            label: 'Explore',
          ),
          NavigationDestination(
            icon: Icon(Icons.favorite_border),
            label: 'Saved',
          ),
          NavigationDestination(
            icon: Icon(Icons.calendar_today_outlined),
            label: 'Trips',
          ),
        ],
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 720),
            child: RefreshIndicator(
              onRefresh: load,
              child: ListView.builder(
                controller: scroll,
                physics: const AlwaysScrollableScrollPhysics(),
                padding: inset,
                itemCount: items.length + 2,
                itemBuilder: (context, i) {
                  if (i == 0) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (index == 0) ...[
                          if (query.text.isEmpty)
                            const ClipRRect(
                              borderRadius: BorderRadius.all(
                                Radius.circular(20),
                              ),
                              child: AspectRatio(
                                aspectRatio: 2.3,
                                child: CustomPaint(painter: Hills()),
                              ),
                            ),
                          gap,
                          Text(
                            'Where to next?',
                            style: t.textTheme.headlineSmall,
                          ),
                          gap,
                          TextField(
                            controller: query,
                            textInputAction: TextInputAction.search,
                            onSubmitted: search,
                            onChanged: (v) {
                              debounce?.cancel();
                              debounce = Timer(
                                const Duration(milliseconds: 350),
                                refresh,
                              );
                            },
                            decoration: InputDecoration(
                              hintText: 'City or property',
                              prefixIcon: const Icon(Icons.search),
                              suffixIcon: IconButton(
                                tooltip: 'Clear search',
                                onPressed: () {
                                  query.clear();
                                  refresh();
                                },
                                icon: const Icon(Icons.close),
                              ),
                            ),
                          ),
                          if (suggestions.isNotEmpty)
                            Wrap(
                              spacing: 8,
                              children: [
                                for (final city in suggestions)
                                  ActionChip(
                                    avatar: const Icon(
                                      Icons.location_on_outlined,
                                    ),
                                    label: Text(city),
                                    onPressed: () {
                                      query.text = city;
                                      search(city);
                                    },
                                  ),
                              ],
                            ),
                          if (api.recent.isNotEmpty && query.text.isEmpty)
                            Wrap(
                              spacing: 8,
                              children: [
                                for (final s in api.recent)
                                  ActionChip(
                                    label: Text(s),
                                    onPressed: () {
                                      query.text = s;
                                      search(s);
                                    },
                                  ),
                              ],
                            ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              PopupMenuButton<int>(
                                tooltip: 'Guests',
                                onSelected: (v) {
                                  guests = v;
                                  refresh();
                                },
                                itemBuilder: (_) => [
                                  for (int n = 1; n <= 12; n++)
                                    PopupMenuItem(
                                      value: n,
                                      child: Text(
                                        '$n guest${n == 1 ? '' : 's'}',
                                      ),
                                    ),
                                ],
                                child: ConstrainedBox(
                                  constraints: const BoxConstraints(
                                    minHeight: 48,
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      const Icon(Icons.person_outline),
                                      Text(
                                        ' $guests guest${guests == 1 ? '' : 's'}',
                                        style: t.textTheme.titleMedium
                                            ?.copyWith(
                                              color: t.colorScheme.onSurface,
                                            ),
                                      ),
                                      const Icon(Icons.expand_more),
                                    ],
                                  ),
                                ),
                              ),
                              IconButton(
                                tooltip: 'Dates and budget',
                                onPressed: selectFilters,
                                icon: Icon(
                                  Icons.tune,
                                  color: filters.active
                                      ? t.colorScheme.primary
                                      : null,
                                ),
                              ),
                              FilterChip(
                                label: const Text('Lowest price'),
                                selected: price,
                                onSelected: (v) {
                                  price = v;
                                  refresh();
                                },
                              ),
                            ],
                          ),
                          if (filters.active)
                            InputChip(
                              label: Text(filters.summary),
                              onPressed: selectFilters,
                              onDeleted: () {
                                filters = const Filters();
                                refresh();
                              },
                            ),
                          gap,
                          Text(
                            'Places to stay',
                            style: t.textTheme.titleLarge?.copyWith(
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ] else
                          Text(
                            index == 1 ? 'Saved places' : 'Your trips',
                            style: t.textTheme.headlineSmall,
                          ),
                        if (index == 2 && !gated) ...[
                          gap,
                          TripFilters(
                            selected: group,
                            onChange: (v) {
                              group = v;
                              refresh();
                            },
                          ),
                        ],
                        if (cached)
                          const Notice(
                            'Offline · Saved results only. Reconnect to check dates.',
                          ),
                        gap,
                      ],
                    );
                  }
                  if (i <= items.length) {
                    final item = items[i - 1];
                    return index == 2
                        ? Trip(item, key: ValueKey(item['id']), reload: refresh)
                        : RoomCard(item, onTap: () => open(item));
                  }
                  if (gated) {
                    return ActionButton('Sign in to continue', () async {
                      await context.push('/account');
                    });
                  }
                  if (loading) {
                    return const LinearProgressIndicator(
                      semanticsLabel: 'Loading stays',
                    );
                  }
                  if (error != null)
                    return Notice(
                      error!,
                      retry: () => load(next: items.isNotEmpty),
                    );
                  if (items.isEmpty) {
                    return Notice(
                      [
                        'No stays found. Try another city or fewer guests.',
                        'Save a room with the heart on its details page.',
                        group == "all"
                            ? 'Your reservations will appear here.'
                            : 'No reservations in this group.',
                      ][index],
                    );
                  }
                  if (more) {
                    return ActionButton('Show more', () => load(next: true));
                  }
                  return gap;
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class RoomCard extends StatelessWidget {
  final Json item;
  final VoidCallback onTap;
  const RoomCard(this.item, {super.key, required this.onTap});
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 24),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          RoomPhoto(item),
          const SizedBox(height: 10),
          Text(item['title'], style: Theme.of(context).textTheme.titleMedium),
          if (item['votes'] != null)
            Text(
              "${(item['average'] as num).toStringAsFixed(1)} of 5 · ${item['votes']} verified ratings",
            ),
          Text(
            "${item['city']} · ${item['room']} · Sleeps ${item['capacity']}",
          ),
          Text(
            "${money(item['rate'])} / night",
            style: Theme.of(context).textTheme.titleMedium,
          ),
        ],
      ),
    ),
  );
}
