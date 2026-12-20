import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'core/service.dart';
import 'core/design.dart';
import 'features/explore.dart';
import 'features/reservation.dart';
import 'features/account.dart';
import 'features/security.dart';
import 'features/profile.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  LicenseRegistry.addLicense(() async* {
    yield LicenseEntryWithLineBreaks([
      'Manrope',
    ], await rootBundle.loadString('assets/OFL.txt'));
  });
  runApp(const ProviderScope(child: Staybook()));
}

class Staybook extends ConsumerStatefulWidget {
  const Staybook({super.key});
  @override
  ConsumerState<Staybook> createState() => _StaybookState();
}

class _StaybookState extends ConsumerState<Staybook> {
  late final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (_, _) => const Home(),
        routes: [
          GoRoute(path: 'account', builder: (_, _) => const Account()),
          GoRoute(
            path: 'room',
            redirect: (_, s) => s.extra is Json ? null : '/',
            builder: (_, s) => Reservation(s.extra! as Json),
          ),
          GoRoute(
            path: 'security',
            builder: (_, _) => const SecurityPage(reset: false),
          ),
          GoRoute(
            path: 'reset',
            builder: (_, _) => const SecurityPage(reset: true),
          ),
          GoRoute(path: 'profile', builder: (_, _) => const Profile()),
          GoRoute(path: 'host', builder: (_, _) => const Host()),
        ],
      ),
    ],
  );
  @override
  void initState() {
    super.initState();
    ref.read(service).restore();
  }

  @override
  void dispose() {
    router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MaterialApp.router(
    title: 'Staybook',
    debugShowCheckedModeBanner: false,
    theme: theme(Brightness.light),
    darkTheme: theme(Brightness.dark),
    routerConfig: router,
  );
}
