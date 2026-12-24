import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'api_client.dart';

void main() {
  runApp(const SevoraApp());
}

class SevoraApp extends StatelessWidget {
  const SevoraApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SEVORA',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF1F7A4D)),
        scaffoldBackgroundColor: const Color(0xFFF7F5EF),
        fontFamily: 'sans-serif',
      ),
      home: const AuthGate(),
    );
  }
}

class AuthGate extends StatefulWidget {
  const AuthGate({super.key});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  final _storage = const FlutterSecureStorage();
  final _api = SevoraApiClient();
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  final _name = TextEditingController();
  final _selectedRoles = <String>{"CUSTOMER"};
  String? _testOtp;
  String? _accessToken;
  String? _refreshToken;
  Map<String, dynamic>? _profile;
  String _step = "loading";
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _restoreSession();
  }

  Future<void> _restoreSession() async {
    final token = await _storage.read(key: "accessToken");
    if (token == null) {
      if (mounted) setState(() => _step = "phone");
      return;
    }
    try {
      final profile = await _api.profile(token);
      if (mounted) {
        setState(() {
          _accessToken = token;
          _profile = profile;
          _step = "app";
        });
      }
    } catch (_) {
      await _storage.deleteAll();
      if (mounted) setState(() => _step = "phone");
    }
  }

  Future<void> _requestOtp() async {
    setState(() { _busy = true; _error = null; });
    try {
      final result = await _api.requestOtp(_phone.text.trim());
      setState(() {
        _testOtp = result["testOtp"] as String?;
        _step = "otp";
      });
    } catch (error) {
      setState(() => _error = error.toString().replaceFirst("Exception: ", ""));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyOtp() async {
    setState(() { _busy = true; _error = null; });
    try {
      final result = await _api.verifyOtp(_phone.text.trim(), _otp.text.trim());
      final token = result["accessToken"] as String;
      final refresh = result["refreshToken"] as String;
      final user = result["user"] as Map<String, dynamic>;
      if ((user["roles"] as List<dynamic>).isEmpty) {
        setState(() {
          _accessToken = token;
          _refreshToken = refresh;
          _step = "roles";
        });
      } else {
        final profile = await _api.profile(token);
        await _showApp(profile, token, refresh);
      }
    } catch (error) {
      setState(() => _error = error.toString().replaceFirst("Exception: ", ""));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _finishRoleSetup() async {
    final token = _accessToken;
    if (token == null) return;
    setState(() { _busy = true; _error = null; });
    try {
      final profile = await _api.selectInitialRoles(
        token,
        _selectedRoles.toList(),
        _name.text,
      );
      await _showApp(profile, token, _refreshToken ?? "");
    } catch (error) {
      setState(() => _error = error.toString().replaceFirst("Exception: ", ""));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _showApp(
    Map<String, dynamic> profile,
    String token,
    String refresh,
  ) async {
    if (token.isNotEmpty) {
      await _storage.write(key: "accessToken", value: token);
      if (refresh.isNotEmpty) await _storage.write(key: "refreshToken", value: refresh);
    }
    if (!mounted) return;
    setState(() {
      _profile = profile;
      _accessToken = token;
      _refreshToken = refresh;
      _step = "app";
    });
  }

  Future<void> _openPreview() async {
    await _showApp({
      "id": "preview-user",
      "phone": "",
      "displayName": "Preview",
      "activeRole": "CUSTOMER",
      "roles": [
        {"role": "CUSTOMER", "status": "ACTIVE"},
        {"role": "KITCHEN", "status": "ACTIVE"},
        {"role": "RIDER", "status": "ACTIVE"},
      ],
    }, "", "");
  }

  Future<void> _signOut() async {
    await _storage.deleteAll();
    if (mounted) setState(() {
      _profile = null;
      _accessToken = null;
      _step = "phone";
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_step == "loading") {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: const Color(0xFFF1C75B),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Text("S", style: TextStyle(color: Color(0xFF173729), fontFamily: "serif", fontSize: 26, fontWeight: FontWeight.w900)),
                  ),
                  const SizedBox(width: 10),
                  const Text("SEVORA", style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, letterSpacing: 1.2)),
                ],
              ),
              const SizedBox(height: 10),
              const Text("Ab ghar ki yaad nahi, ghar ka khaana.", style: TextStyle(color: Colors.black54, fontSize: 13)),
              const SizedBox(height: 20),
              const CircularProgressIndicator(),
            ],
          ),
        ),
      );
    }
    if (_step == "app" && _profile != null) {
      return RoleHome(
        profile: _profile!,
        accessToken: _accessToken ?? "",
        api: _api,
        onProfileChanged: (profile, token) => setState(() {
          _profile = profile;
          _accessToken = token;
        }),
        onSignOut: _signOut,
      );
    }

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: ListView(
              padding: const EdgeInsets.all(24),
              shrinkWrap: true,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: const Color(0xFFF1C75B),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Text("S", style: TextStyle(fontSize: 26, color: Color(0xFF173729), fontFamily: "serif", fontWeight: FontWeight.w900)),
                    ),
                    const SizedBox(width: 10),
                    const Text("SEVORA", style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, letterSpacing: 1.2)),
                  ],
                ),
                const SizedBox(height: 12),
                const Text("Ab ghar ki yaad nahi, ghar ka khaana.", textAlign: TextAlign.center, style: TextStyle(fontFamily: "serif", fontSize: 16, fontWeight: FontWeight.w600)),
                const SizedBox(height: 8),
                const Text("Home-cooked meals from kitchens around Srinagar Garhwal.", textAlign: TextAlign.center),
                const SizedBox(height: 24),
                if (_step == "phone") ...[
                  TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: "Indian mobile number", hintText: "+91 98765 43210)),
                  const SizedBox(height: 12),
                  FilledButton(onPressed: _busy ? null : _requestOtp, child: Text(_busy ? "Sending code..." : "Continue with phone")),
                  TextButton(onPressed: _openPreview, child: const Text("Explore interactive preview")),
                ],
                if (_step == "otp") ...[
                  Text("Enter the code sent to ${_phone.text}"),
                  const SizedBox(height: 12),
                  TextField(controller: _otp, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: "Verification code")),
                  if (_testOtp != null) Padding(padding: const EdgeInsets.all(8), child: Text("Development OTP: $_testOtp", textAlign: TextAlign.center)),
                  FilledButton(onPressed: _busy ? null : _verifyOtp, child: Text(_busy ? "Verifying..." : "Verify and continue")),
                ],
                if (_step == "roles") ...[
                  TextField(controller: _name, decoration: const InputDecoration(labelText: "Your name (optional)")),
                  const SizedBox(height: 10),
                  const Text("How would you like to use SEVORA?", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                  ...[
                    ("CUSTOMER", "Customer"),
                    ("KITCHEN", "Home Kitchen"),
                    ("RIDER", "Delivery Partner"),
                  ].map((entry) => CheckboxListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _selectedRoles.contains(entry.$1),
                    title: Text(entry.$2),
                    onChanged: (checked) => setState(() {
                      if (checked == true) {
                        _selectedRoles.add(entry.$1);
                      } else {
                        _selectedRoles.remove(entry.$1);
                      }
                    }),
                  )),
                  FilledButton(onPressed: _busy || _selectedRoles.isEmpty ? null : _finishRoleSetup, child: Text(_busy ? "Setting up..." : "Continue")),
                ],
                if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: Colors.red))),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class RoleHome extends StatefulWidget {
  const RoleHome({
    super.key,
    required this.profile,
    required this.accessToken,
    required this.api,
    required this.onProfileChanged,
    required this.onSignOut,
  });

  final Map<String, dynamic> profile;
  final String accessToken;
  final SevoraApiClient api;
  final void Function(Map<String, dynamic>, String) onProfileChanged;
  final VoidCallback onSignOut;

  @override
  State<RoleHome> createState() => _RoleHomeState();
}

class _RoleHomeState extends State<RoleHome> {
  String currentRole = "CUSTOMER";
  int customerSection = 0;
  int cartCount = 0;
  bool kitchenOnline = false;
  bool riderOnline = false;
  bool notificationsEnabled = true;
  bool remindersEnabled = true;
  late Map<String, dynamic> userProfile;
  late String accessToken;
  final List<String> pendingRoles = [];

  @override
  void initState() {
    super.initState();
    userProfile = Map<String, dynamic>.from(widget.profile);
    accessToken = widget.accessToken;
    currentRole = userProfile["activeRole"] as String? ?? "CUSTOMER";
    final assignments = userProfile["roles"] as List<dynamic>? ?? [];
    for (final assignment in assignments) {
      if (assignment is Map<String, dynamic> && assignment["status"] == "PENDING") {
        final role = assignment["role"] as String?;
        if (role != null) pendingRoles.add(role);
      }
    }
    if (currentRole == "KITCHEN" && accessToken.isNotEmpty) {
      _loadKitchenAvailability();
    }
  }

  List<String> get availableRoles {
    final assignments = userProfile["roles"] as List<dynamic>? ?? [];
    final active = assignments
        .whereType<Map<String, dynamic>>()
        .where((assignment) => assignment["status"] == "ACTIVE")
        .map((assignment) => assignment["role"] as String)
        .where((role) => role != "ADMIN")
        .toList();
    if (!active.contains("CUSTOMER")) active.insert(0, "CUSTOMER");
    return [...active, "SETTINGS"];
  }

  void notify(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _loadKitchenAvailability() async {
    try {
      final kitchen = await widget.api.kitchenProfile(accessToken);
      if (mounted) {
        setState(() {
          kitchenOnline = kitchen["online"] as bool? ?? false;
        });
      }
    } catch (error) {
      if (mounted) notify(error.toString().replaceFirst("Exception: ", ""));
    }
  }

  Future<void> _setKitchenOnline(bool value) async {
    if (accessToken.isNotEmpty) {
      try {
        await widget.api.setKitchenAvailability(accessToken, value);
      } catch (error) {
        if (mounted) notify(error.toString().replaceFirst("Exception: ", ""));
        return;
      }
    }
    if (mounted) setState(() => kitchenOnline = value);
  }

  Future<void> _setRiderOnline(bool value) async {
    if (accessToken.isNotEmpty) {
      try {
        await widget.api.setRiderAvailability(accessToken, value);
      } catch (error) {
        if (mounted) notify(error.toString().replaceFirst("Exception: ", ""));
        return;
      }
    }
    if (mounted) setState(() => riderOnline = value);
  }

  Future<void> selectRole(int index) async {
    final destinations = availableRoles;
    final nextRole = destinations[index];
    final targetRole = nextRole == "SETTINGS" && currentRole == "KITCHEN"
        ? "CUSTOMER"
        : nextRole;
    if (targetRole != "SETTINGS" &&
        targetRole != currentRole &&
        accessToken.isNotEmpty) {
      try {
        final result = await widget.api.switchRole(accessToken, targetRole);
        accessToken = result["accessToken"] as String;
        userProfile = {...userProfile, "activeRole": targetRole};
        widget.onProfileChanged(userProfile, accessToken);
      } catch (error) {
        if (mounted) notify(error.toString().replaceFirst("Exception: ", ""));
        return;
      }
    }
    final wentCustomerOffline =
        currentRole == "KITCHEN" && targetRole != "KITCHEN" && kitchenOnline;
    if (!mounted) return;
    setState(() {
      currentRole = nextRole;
      if (targetRole != "KITCHEN") kitchenOnline = false;
    });
    if (wentCustomerOffline && nextRole == "CUSTOMER") {
      notify("Your kitchen is offline in Customer mode.");
    }
    if (nextRole == "KITCHEN" && accessToken.isNotEmpty) {
      await _loadKitchenAvailability();
    }
  }

  @override
  Widget build(BuildContext context) {
    final destinations = availableRoles;
    final selectedIndex = destinations.indexOf(currentRole);
    final pages = <String, Widget>{
      "CUSTOMER": customerPage(),
      "KITCHEN": kitchenPage(),
      "RIDER": riderPage(),
      "SETTINGS": settingsPage(),
    };

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: const Color(0xFFF1C75B),
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Text(
                "S",
                style: TextStyle(
                  color: Color(0xFF173729),
                  fontFamily: "serif",
                  fontWeight: FontWeight.w900,
                  fontSize: 22,
                ),
              ),
            ),
            const SizedBox(width: 10),
            const Text(
              "SEVORA",
              style: TextStyle(fontWeight: FontWeight.w900, letterSpacing: 1.2),
            ),
          ],
        ),
        centerTitle: false,
        backgroundColor: const Color(0xFFF7F5EF),
      ),
      body: pages[currentRole] ?? customerPage(),
      bottomNavigationBar: NavigationBar(
        selectedIndex: selectedIndex < 0 ? 0 : selectedIndex,
        onDestinationSelected: selectRole,
        destinations: destinations.map((role) {
          switch (role) {
            case "KITCHEN":
              return const NavigationDestination(icon: Icon(Icons.storefront), label: "Kitchen");
            case "RIDER":
              return const NavigationDestination(icon: Icon(Icons.delivery_dining), label: "Rider");
            case "SETTINGS":
              return const NavigationDestination(icon: Icon(Icons.settings), label: "Settings");
            default:
              return const NavigationDestination(icon: Icon(Icons.restaurant), label: "Customer");
          }
        }).toList(),
      ),
    );
  }

  Widget customerPage() {
    final labels = const [
      "Order What's Available",
      "Schedule an Order",
      "Create Your Own Meal",
      "Group Order",
    ];
    return SafeArea(
      top: false,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text("Choose your order", style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 14),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: labels.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              mainAxisExtent: 76,
              mainAxisSpacing: 8,
              crossAxisSpacing: 8,
            ),
            itemBuilder: (_, index) {
              final selected = customerSection == index;
              const icons = [
                Icons.restaurant_menu,
                Icons.calendar_today,
                Icons.tune,
                Icons.group_add,
              ];
              return Material(
                color: selected ? const Color(0xFFE8F4EC) : Colors.white,
                borderRadius: BorderRadius.circular(14),
                child: InkWell(
                  borderRadius: BorderRadius.circular(14),
                  onTap: () => setState(() => customerSection = index),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(
                        color: selected ? const Color(0xFF1F7A4D) : Colors.black12,
                      ),
                    ),
                    child: Row(
                      children: [
                        Icon(icons[index], color: const Color(0xFF1F7A4D), size: 20),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            labels[index],
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              );
            },
          ),
          const SizedBox(height: 18),
          if (customerSection == 0) _availableMeals(),
          if (customerSection == 1) _scheduledForm(),
          if (customerSection == 2) _customMeal(),
          if (customerSection == 3) _groupOrder(),
        ],
      ),
    );
  }

  Widget _availableMeals() {
    final meals = [
      ("Dal Chawal", "Pahadi Maa", "Made to Order", 65),
      ("Kafuli", "Mountain Kitchen", "Made to Order", 65),
    ];
    return Column(
      children: meals.map((meal) {
        return Card(
          margin: const EdgeInsets.only(bottom: 12),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 64,
                      height: 64,
                      decoration: BoxDecoration(
                        color: const Color(0xFFE8F4EC),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Icon(Icons.rice_bowl, color: Color(0xFF1F7A4D)),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(meal.$1, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
                          Text(meal.$2, style: const TextStyle(color: Colors.black54)),
                          const SizedBox(height: 5),
                          Text(meal.$3, style: const TextStyle(fontSize: 12)),
                        ],
                      ),
                    ),
                    Text("Rs ${meal.$4}", style: const TextStyle(fontWeight: FontWeight.w900)),
                  ],
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () {
                      setState(() => cartCount++);
                      notify("${meal.$1} added to cart");
                    },
                    child: Text("Add to cart${cartCount > 0 ? ' ($cartCount)' : ''}"),
                  ),
                ),
              ],
            ),
          ),
        );
      }).toList(),
    );
  }

  Widget _scheduledForm() {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text("Schedule a meal", style: TextStyle(fontFamily: "serif", fontSize: 20, fontWeight: FontWeight.bold)),
            const SizedBox(height: 12),
            const DropdownMenu<String>(
              width: double.infinity,
              initialSelection: "Pahadi Maa",
              label: Text("Kitchen"),
              dropdownMenuEntries: [
                DropdownMenuEntry(value: "Pahadi Maa", label: "Pahadi Maa"),
                DropdownMenuEntry(value: "Mountain Kitchen", label: "Mountain Kitchen"),
              ],
            ),
            const SizedBox(height: 10),
            const TextField(decoration: InputDecoration(labelText: "Date", hintText: "25 Dec 2026")),
            const SizedBox(height: 10),
            const TextField(decoration: InputDecoration(labelText: "Time", hintText: "7:30 PM")),
            const SizedBox(height: 16),
            const Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text("Final price"), Text("Rs 65", style: TextStyle(fontWeight: FontWeight.bold))]),
            const SizedBox(height: 12),
            SizedBox(width: double.infinity, child: FilledButton(onPressed: () => notify("Scheduled order confirmed"), child: const Text("Confirm schedule"))),
          ],
        ),
      ),
    );
  }

  Widget _customMeal() {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text("Create your own meal", style: TextStyle(fontFamily: "serif", fontSize: 20, fontWeight: FontWeight.bold)),
            const SizedBox(height: 12),
            const SegmentedButton<String>(
              segments: [
                ButtonSegment(value: "adjust", label: Text("Adjust")),
                ButtonSegment(value: "new", label: Text("New dish")),
              ],
              selected: {"adjust"},
            ),
            const SizedBox(height: 12),
            const TextField(decoration: InputDecoration(labelText: "Instructions")),
            const SizedBox(height: 12),
            SizedBox(width: double.infinity, child: FilledButton(onPressed: () => notify("Customisation sent for price approval"), child: const Text("Review final price"))),
          ],
        ),
      ),
    );
  }

  Widget _groupOrder() {
    int people = 2;
    return StatefulBuilder(
      builder: (context, setInnerState) => Card(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            children: [
              const Text("How many people are ordering?", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  IconButton(onPressed: () => setInnerState(() => people = people > 2 ? people - 1 : 2), icon: const Icon(Icons.remove_circle_outline)),
                  Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text("$people", style: const TextStyle(fontSize: 28, fontWeight: FontWeight.bold))),
                  IconButton(onPressed: () => setInnerState(() => people++), icon: const Icon(Icons.add_circle_outline)),
                ],
              ),
              Text(people == 2 ? "DUO ORDER" : "GROUP ORDER", style: const TextStyle(color: Color(0xFF1F7A4D), fontWeight: FontWeight.bold)),
              const SizedBox(height: 8),
              Text("Rs ${people * 50}", style: const TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
              const SizedBox(height: 14),
              SizedBox(width: double.infinity, child: FilledButton(onPressed: () => notify("Invitation link copied"), child: const Text("Share invitation"))),
            ],
          ),
        ),
      ),
    );
  }

  Widget kitchenPage() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text("Today's kitchen", style: TextStyle(fontFamily: "serif", fontSize: 26, fontWeight: FontWeight.bold)),
        const SizedBox(height: 12),
        SwitchListTile(
          title: const Text("Kitchen online"),
          subtitle: const Text("Accept new orders"),
          value: kitchenOnline,
          onChanged: _setKitchenOnline,
        ),
        const Card(
          child: ListTile(
            leading: CircleAvatar(child: Icon(Icons.receipt_long)),
            title: Text("Today's earnings"),
            trailing: Text("Rs 1,248", style: TextStyle(fontWeight: FontWeight.bold)),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text("New order #SV-1042", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
                const Text("2 x Aloo Puri"),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: OutlinedButton(onPressed: () => notify("Order rejected"), child: const Text("Reject"))),
                    const SizedBox(width: 8),
                    Expanded(child: FilledButton(onPressed: () => notify("Order accepted"), child: const Text("Accept"))),
                  ],
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget riderPage() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text("Rider workspace", style: TextStyle(fontFamily: "serif", fontSize: 26, fontWeight: FontWeight.bold)),
        const SizedBox(height: 12),
        SwitchListTile(
          title: Text(riderOnline ? "You are online" : "You are offline"),
          subtitle: const Text("Availability within 8 km"),
          value: riderOnline,
          onChanged: _setRiderOnline,
        ),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text("Nearest delivery", style: TextStyle(fontWeight: FontWeight.bold, fontSize: 18)),
                const SizedBox(height: 8),
                const Text("Garhwali Rasoi -> Customer"),
                const Text("Distance: 3.2 km"),
                const SizedBox(height: 12),
                SizedBox(width: double.infinity, child: FilledButton(onPressed: () => notify("Delivery route started"), child: const Text("Accept delivery"))),
              ],
            ),
          ),
        ),
      ],
    );
  }

  Widget settingsPage() {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Text("Settings", style: TextStyle(fontFamily: "serif", fontSize: 26, fontWeight: FontWeight.bold)),
        const SizedBox(height: 12),
        Card(
          child: ListTile(
            leading: CircleAvatar(child: Icon(Icons.person)),
            title: Text((userProfile["displayName"] as String?) ?? "Your SEVORA account"),
            subtitle: Text((userProfile["phone"] as String?) ?? "Sample preview account"),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text("Manage roles", style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                const SizedBox(height: 8),
                ...availableRoles.where((role) => role != "SETTINGS").map((role) => ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.check_circle, color: Color(0xFF1F7A4D)),
                  title: Text(_roleLabel(role)),
                  subtitle: const Text("Active"),
                )),
                ...pendingRoles.map((role) => ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.hourglass_top),
                  title: Text(_roleLabel(role)),
                  subtitle: const Text("Pending admin approval"),
                )),
                Wrap(
                  spacing: 8,
                  children: [
                    OutlinedButton(
                      onPressed: availableRoles.contains("KITCHEN") || pendingRoles.contains("KITCHEN")
                          ? null
                          : () => _addRole("KITCHEN"),
                      child: const Text("Add Home Kitchen"),
                    ),
                    OutlinedButton(
                      onPressed: availableRoles.contains("RIDER") || pendingRoles.contains("RIDER")
                          ? null
                          : () => _addRole("RIDER"),
                      child: const Text("Add Delivery Partner"),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: Column(
            children: [
              SwitchListTile(
                title: const Text("Order and delivery updates"),
                value: notificationsEnabled,
                onChanged: (value) => setState(() => notificationsEnabled = value),
              ),
              SwitchListTile(
                title: const Text("Kitchen availability reminders"),
                value: remindersEnabled,
                onChanged: (value) => setState(() => remindersEnabled = value),
              ),
              const ListTile(
                leading: Icon(Icons.language),
                title: Text("Language"),
                subtitle: Text("English"),
                trailing: Icon(Icons.chevron_right),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        const Card(
          child: ListTile(
            leading: Icon(Icons.lock_outline),
            title: Text("Account & privacy"),
            subtitle: Text("Admin tools are reserved for authorised SEVORA staff."),
          ),
        ),
        const SizedBox(height: 12),
        Card(
          child: ListTile(
            leading: const Icon(Icons.logout),
            title: const Text("Sign out"),
            onTap: widget.onSignOut,
          ),
        ),
      ],
    );
  }

  String _roleLabel(String role) {
    switch (role) {
      case "CUSTOMER":
        return "Customer";
      case "KITCHEN":
        return "Home Kitchen";
      case "RIDER":
        return "Delivery Partner";
      default:
        return role;
    }
  }

  Future<void> _addRole(String role) async {
    if (accessToken.isEmpty) {
      setState(() => pendingRoles.add(role));
      return;
    }
    try {
      final profile = await widget.api.addRole(accessToken, role);
      setState(() {
        userProfile = profile;
        if (!pendingRoles.contains(role)) pendingRoles.add(role);
      });
      widget.onProfileChanged(userProfile, accessToken);
      notify("Role request submitted for verification.");
    } catch (error) {
      notify(error.toString().replaceFirst("Exception: ", ""));
    }
  }
}
