import 'package:flutter/material.dart';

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
      home: const RoleHome(),
    );
  }
}

class RoleHome extends StatefulWidget {
  const RoleHome({super.key});

  @override
  State<RoleHome> createState() => _RoleHomeState();
}

class _RoleHomeState extends State<RoleHome> {
  int roleIndex = 0;
  int customerSection = 0;
  int cartCount = 0;
  bool kitchenOnline = true;
  bool riderOnline = false;

  static const roles = ["Customer", "Kitchen", "Rider"];

  void notify(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final pages = [
      customerPage(),
      kitchenPage(),
      riderPage(),
    ];

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          "SEVORA",
          style: TextStyle(fontWeight: FontWeight.w900, letterSpacing: 1.2),
        ),
        centerTitle: false,
        backgroundColor: const Color(0xFFF7F5EF),
      ),
      body: pages[roleIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: roleIndex,
        onDestinationSelected: (index) => setState(() => roleIndex = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.restaurant), label: "Customer"),
          NavigationDestination(icon: Icon(Icons.storefront), label: "Kitchen"),
          NavigationDestination(icon: Icon(Icons.delivery_dining), label: "Rider"),
        ],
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
          Text(
            "Ghar ka khaana, abhi",
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              fontFamily: "serif",
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            height: 44,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: labels.length,
              separatorBuilder: (_, __) => const SizedBox(width: 8),
              itemBuilder: (_, index) => ChoiceChip(
                label: Text(labels[index]),
                selected: customerSection == index,
                onSelected: (_) => setState(() => customerSection = index),
              ),
            ),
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
      ("Aloo Puri", "Garhwali Rasoi", "Ready Now", 65),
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
              initialSelection: "Garhwali Rasoi",
              label: Text("Kitchen"),
              dropdownMenuEntries: [
                DropdownMenuEntry(value: "Garhwali Rasoi", label: "Garhwali Rasoi"),
                DropdownMenuEntry(value: "Pahadi Maa", label: "Pahadi Maa"),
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
          onChanged: (value) => setState(() => kitchenOnline = value),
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
          onChanged: (value) => setState(() => riderOnline = value),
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
}
