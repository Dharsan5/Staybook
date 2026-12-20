import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:staybook/core/service.dart';
import 'package:staybook/core/design.dart';
import 'package:staybook/main.dart';
import 'package:staybook/features/gallery.dart';
import 'package:staybook/features/closures.dart';

class Fixture extends StayService {
  final tickets = <Json>[];
  bool reports = false;
  bool offline = false;
  Json? booking;
  bool rejectConfirm = false;
  int? clock;
  String? lastFilter;
  bool pages = false;
  @override
  int get nowMs => clock ?? super.nowMs;
  bool authenticated = true;
  @override
  bool get signedIn => authenticated;
  @override
  Future<void> restore() async {
    ready = true;
  }

  @override
  Future<Json> call(String action, [Json? body, CancelToken? cancel]) async {
    if (action == 'closures') {
      return {
        'nights': ['2027-01-31', '2027-02-01', '2027-02-03'],
      };
    }
    if (action == 'inbox') {
      return {'items': tickets, 'handle': 'traveler', 'nickname': 'Asha'};
    }
    if (action == 'contact') {
      tickets.add({
        ...body!,
        'created': 1797655000000,
        'id': 'example',
        'state': 'open',
      });
      return {};
    }
    if (action == 'withdraw') {
      tickets.first['state'] = 'withdrawn';
      return {};
    }
    if (action == 'mine' && reports) {
      return {
        'items': [
          {
            'id': '1',
            'room': 'Suite',
            'title': 'Banyan',
            'state': 'published',
            'rate': 12000,
          },
        ],
        'summary': {
          'confirmed': 2,
          'gross': 20000,
          'atProperty': 12000,
          'sandbox': 8000,
          'refundCount': 1,
          'refundDue': 3000,
        },
      };
    }
    if (offline) throw const Problem('Offline');
    if (action == 'recovery') return {'recovery': 'a' * 43};
    if (action == 'quote') {
      return {'nights': 2, 'rate': 120000, 'payable': 240000};
    }
    if (action == 'hold') {
      booking = {
        ...body!,
        'id': 'example',
        'title': 'Banyan House',
        'room': 'Garden suite',
        'payable': 240000,
        'status': 'held',
        'expires': DateTime.now().millisecondsSinceEpoch + 600000,
      };
      return booking!;
    }
    if (action == 'confirm') {
      if (rejectConfirm) throw const Problem('Reservation expired');
      booking!['status'] = 'confirmed';
      return booking!;
    }
    if ((action == 'trips' || action == 'arrivals') && pages) {
      lastFilter = body?['filter'];
      final more = body?['cursor'] == null;
      return {
        'items': [
          {
            'id': more ? 'first' : 'second',
            'title': 'Banyan House',
            'room': more ? 'Garden' : 'Loft',
            'arrival': '2027-01-10',
            'departure': '2027-01-12',
            'guests': 2,
            'payable': 120000,
            'status': 'cancelled',
          },
        ],
        'more': more,
        'next': more ? {'id': 'first', 'created': 1} : null,
      };
    }
    if (action == 'trips' && booking != null) {
      return {
        'items': [booking],
      };
    }
    if (action == 'search') {
      return {
        'items': [
          {
            'id': 'room',
            'title': 'Banyan House',
            'city': 'Pune',
            'room': 'Garden suite',
            'capacity': 2,
            'photo': '',
            'rate': 120000,
            'amenities': 'WiFi, garden',
          },
        ],
      };
    }
    return {'items': []};
  }
}

Future<void> render(
  WidgetTester tester,
  Fixture fixture, {
  int width = 390,
  bool dark = false,
  double scale = 1,
}) async {
  tester.view.physicalSize = Size(width.toDouble(), 844);
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.platformBrightnessTestValue = dark
      ? Brightness.dark
      : Brightness.light;
  tester.platformDispatcher.textScaleFactorTestValue = scale;
  addTearDown(() {
    tester.view.resetPhysicalSize();
    tester.view.resetDevicePixelRatio();
    tester.platformDispatcher.clearAllTestValues();
  });
  await tester.pumpWidget(
    ProviderScope(
      overrides: [service.overrideWithValue(fixture)],
      child: const RepaintBoundary(key: Key('app'), child: Staybook()),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final font = FontLoader('Manrope')
      ..addFont(rootBundle.load('assets/Manrope.ttf'));
    final icons = FontLoader('MaterialIcons')
      ..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'));
    await font.load();
    await icons.load();
  });
  test('Cover is first, blank lines ignored, duplicates rejected', () {
    expect(photoFields(' a\n\nb '), {
      'photo': 'a',
      'gallery': ['b'],
    });
    expect(() => photoFields('a\na'), throwsA(isA<Problem>()));
    expect(() => photoFields('a\nb\nc\nd\ne'), throwsA(isA<Problem>()));
  });
  testWidgets(
    'Gallery works with unavailable images and offers fullscreen controls',
    (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: RoomGallery({
              'photo': 'https://img.invalid/a.jpg',
              'gallery': ['https://img.invalid/b.jpg'],
              'title': 'Room',
              'room': 'A',
            }),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Next photo'));
      await tester.pumpAndSettle();
      expect(find.text('2 / 2'), findsOneWidget);
      await tester.tap(find.byTooltip('Enlarge photo'));
      await tester.pumpAndSettle();
      expect(find.text('Photo 2 of 2'), findsOneWidget);
      await tester.tap(find.byTooltip('Close'));
      await tester.pumpAndSettle();
      expect(find.text('Photo 2 of 2'), findsNothing);
    },
  );
  test('price preserves paise', () {
    expect(money(12345), '₹123.45');
  });
  for (final w in [320, 360, 375, 390, 412, 430, 768, 1024]) {
    testWidgets('Explore and room at $w', (tester) async {
      await render(
        tester,
        Fixture(),
        width: w,
        dark: w == 412 || w == 768,
        scale: w == 320 ? 1.6 : 1,
      );
      expect(tester.takeException(), isNull);
      if (w == 390 || w == 412) {
        await expectLater(
          find.byKey(const Key('app')),
          matchesGoldenFile('goldens/explore-$w.png'),
        );
        await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
        await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        await expectLater(tester, meetsGuideline(textContrastGuideline));
      }
      await tester.ensureVisible(find.text('Banyan House'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Banyan House'));
      await tester.pumpAndSettle();
      expect(find.text('Choose dates'), findsOneWidget);
      expect(tester.takeException(), isNull);
      if (w == 390) {
        await expectLater(
          find.byKey(const Key('app')),
          matchesGoldenFile('goldens/room.png'),
        );
      }
    });
  }
  testWidgets(
    'Trip status uses server time and allows a fresh check after expiry',
    (tester) async {
      final fixture = Fixture()..clock = 1797655000000;
      fixture.booking = {
        'id': 'example',
        'status': 'held',
        'title': 'Banyan House',
        'room': 'Garden suite',
        'arrival': '2027-01-10',
        'departure': '2027-01-12',
        'guests': 2,
        'payable': 240000,
        'expires': fixture.nowMs + 90000,
      };
      await render(tester, fixture);
      await tester.tap(find.text('Trips'));
      await tester.pumpAndSettle();
      expect(find.text('Time left · 1:30'), findsOneWidget);
      await expectLater(
        find.byKey(const Key('app')),
        matchesGoldenFile('goldens/held.png'),
      );
      fixture.clock = fixture.nowMs + 90000;
      await tester.pump(const Duration(seconds: 1));
      expect(find.text('Confirm and pay at property'), findsNothing);
      expect(find.text('Refresh status'), findsOneWidget);
      fixture.booking!['status'] = 'confirmed';
      await tester.tap(find.text('Refresh status'));
      await tester.pumpAndSettle();
      expect(find.textContaining('No online payment'), findsOneWidget);
    },
  );
  testWidgets('Guest and host filter changes reset the page cursor', (
    tester,
  ) async {
    final fixture = Fixture()..pages = true;
    await render(tester, fixture);
    await tester.tap(find.text('Trips'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('All reservations'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancelled').last);
    await tester.pumpAndSettle();
    expect(fixture.lastFilter, 'cancelled');
    await tester.tap(find.text('Show more'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Loft'), findsOneWidget);
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Host a room'));
    await tester.pumpAndSettle();
    expect(fixture.lastFilter, 'all');
    await tester.ensureVisible(find.text('More reservations'));
    await tester.tap(find.text('More reservations'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Loft'), findsOneWidget);
    await tester.tap(find.text('All reservations'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Past stays').last);
    await tester.pumpAndSettle();
    expect(fixture.lastFilter, 'past');
    expect(find.textContaining('Loft'), findsNothing);
  });
  testWidgets('Quote, hold and server confirmation with retry', (tester) async {
    final api = Fixture()..rejectConfirm = true;
    await render(tester, api);
    Future<void> tap(String label) async {
      final control = find.text(label);
      await tester.ensureVisible(control);
      await tester.pumpAndSettle();
      await tester.tap(control);
      await tester.pumpAndSettle();
    }

    await tap('Banyan House');
    await tap('Choose dates');
    final dialog = find.byType(DateRangePickerDialog);
    expect(dialog, findsOneWidget);
    final day = DateTime.now().add(const Duration(days: 2));
    Navigator.of(tester.element(dialog))
        .pop(DateTimeRange(start: day, end: day.add(const Duration(days: 2))));
    await tester.pumpAndSettle();
    await tap('Check availability');
    expect(find.text('Total ₹2,400'), findsOneWidget);
    await tap('Hold for 10 minutes');
    await tap('Confirm and pay at property');
    expect(find.text('Reservation expired'), findsOneWidget);
    expect(api.booking!['status'], 'held');
    api.rejectConfirm = false;
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tap('Confirm and pay at property');
    expect(find.text('Your trips'), findsOneWidget);
    expect(api.booking!['status'], 'confirmed');
    expect(find.textContaining('No online payment'), findsOneWidget);
  });
  testWidgets('Login form and registration entry', (tester) async {
    await render(tester, Fixture()..authenticated = false);
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    expect(find.text('Sign in'), findsOneWidget);
    await expectLater(
      find.byKey(const Key('app')),
      matchesGoldenFile('goldens/account.png'),
    );
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    expect(find.textContaining('six-digit'), findsOneWidget);
  });
  testWidgets('Host totals distinguish sandbox and collection at property', (
    tester,
  ) async {
    await render(tester, Fixture()..reports = true, width: 320, scale: 1.5);
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Host a room'));
    await tester.pumpAndSettle();
    expect(find.text('Pay at property · ₹120'), findsOneWidget);
    expect(find.text('Test refunds due · ₹30'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('Owner closures group consecutive nights across months', (
    tester,
  ) async {
    await render(tester, Fixture()..reports = true);
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Host a room'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Room availability'));
    await tester.pumpAndSettle();
    expect(find.text('2027-01-31 through 2027-02-01'), findsOneWidget);
    expect(find.text('2027-02-03'), findsOneWidget);
    expect(closureRanges([]), isEmpty);
    await tester.tap(find.text('Choose nights'));
    await tester.pumpAndSettle();
    expect(find.byType(DateRangePickerDialog), findsOneWidget);
  });
  testWidgets('Private requests, history controls and withdrawal', (
    tester,
  ) async {
    final fixture = Fixture()..recent.add('Pune');
    await render(tester, fixture);
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Profile, privacy & support'));
    await tester.pumpAndSettle();
    await expectLater(
      find.byKey(const Key('app')),
      matchesGoldenFile('goldens/profile.png'),
    );
    await tester.tap(find.text('Remember searches'));
    await tester.pumpAndSettle();
    expect(fixture.recent, isEmpty);
    expect(fixture.rememberSearches, isFalse);
    await tester.enterText(
      find.widgetWithText(TextField, 'How can we help?'),
      'Please check the booking',
    );
    await tester.ensureVisible(find.text('Send request'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Send request'));
    await tester.pumpAndSettle();
    expect(fixture.tickets.single['topic'], 'booking');
    await tester.pump(const Duration(seconds: 5));
    await tester.dragFrom(const Offset(14, 640), const Offset(0, -520));
    await tester.pumpAndSettle();
    await expectLater(
      find.byKey(const Key('app')),
      matchesGoldenFile('goldens/inbox.png'),
    );
    await tester.tap(find.text('Withdraw request'));
    await tester.pumpAndSettle();
    expect(fixture.tickets.single['state'], 'withdrawn');
    await tester.dragFrom(const Offset(14, 640), const Offset(0, -520));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Request account deletion'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Go back'));
    await tester.pumpAndSettle();
    expect(fixture.tickets.length, 1);
  });
  testWidgets('Host workflow, add form and empty reservations', (tester) async {
    await render(tester, Fixture());
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Host a room'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add a room'));
    await tester.pumpAndSettle();
    expect(find.text('Submit for approval'), findsOneWidget);
    await expectLater(
      find.byKey(const Key('app')),
      matchesGoldenFile('goldens/host.png'),
    );
    expect(tester.takeException(), isNull);
  });
  testWidgets('Recovery needs both factors and keeps the result hidden', (
    tester,
  ) async {
    await render(tester, Fixture());
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Account security'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Create recovery code'));
    await tester.pumpAndSettle();
    expect(find.text('Enter Current passphrase'), findsOneWidget);
    await tester.enterText(
      find.byType(TextFormField).first,
      'fixture passphrase',
    );
    await tester.enterText(find.byType(TextFormField).last, '123456');
    await tester.tap(find.text('Create recovery code'));
    await tester.pumpAndSettle();
    expect(find.text('Code hidden'), findsOneWidget);
    await tester.tap(find.text('Show code'));
    await tester.pumpAndSettle();
    expect(find.text('a' * 43), findsOneWidget);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    await tester.pump();
    expect(find.text('Code hidden'), findsOneWidget);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
  });
  testWidgets('Forgot passphrase validates empty fields', (tester) async {
    await render(tester, Fixture()..authenticated = false);
    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Forgot passphrase?'));
    await tester.pumpAndSettle();
    await expectLater(
      find.byKey(const Key('app')),
      matchesGoldenFile('goldens/reset.png'),
    );
    await tester.tap(find.text('Change passphrase'));
    await tester.pumpAndSettle();
    expect(find.text('Enter Recovery code'), findsOneWidget);
  });
  testWidgets('Dates and budget filter carries through to room details', (
    tester,
  ) async {
    await render(tester, Fixture());
    await tester.tap(find.byTooltip('Dates and budget'));
    await tester.pumpAndSettle();
    final sheet = find.byType(BottomSheet);
    final budget = find.descendant(of: sheet, matching: find.byType(TextField));
    await tester.enterText(budget, '0');
    await tester.tap(find.text('Show stays'));
    await tester.pumpAndSettle();
    expect(find.textContaining('whole amount'), findsOneWidget);
    await tester.enterText(budget, '1500');
    await tester.tap(find.text('Any dates'));
    await tester.pumpAndSettle();
    final start = DateTime.now().add(const Duration(days: 2));
    Navigator.of(
      tester.element(find.byType(DateRangePickerDialog)),
    ).pop(DateTimeRange(start: start, end: start.add(const Duration(days: 3))));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Show stays'));
    await tester.pumpAndSettle();
    expect(find.textContaining('₹1,500'), findsOneWidget);
    await tester.ensureVisible(find.text('Banyan House'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Banyan House'));
    await tester.pumpAndSettle();
    expect(find.text('Choose dates'), findsNothing);
    expect(find.text('Check availability'), findsOneWidget);
  });
  testWidgets('Offline browse can recover', (tester) async {
    final api = Fixture()..offline = true;
    await render(tester, api);
    expect(find.text('Offline'), findsOneWidget);
    api.offline = false;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Banyan House'), findsOneWidget);
  });
}
