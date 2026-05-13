import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Bike,
  Bell,
  Bus,
  Car,
  CheckCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  Flame,
  Gift,
  HelpCircle,
  History,
  Home,
  Info,
  Landmark,
  LogOut,
  Mail,
  Map,
  MapPin,
  Moon,
  Palette,
  Phone,
  PlayCircle,
  Save,
  Ship,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Trophy,
  Truck,
  User,
  Wallet,
  X,
  Zap
} from 'lucide-react-native';
import { format } from 'date-fns';
import { onAuthStateChanged, signInAnonymously, signOut, User as FirebaseUser } from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from './src/lib/firebase';

type Tab = 'home' | 'tracker' | 'history' | 'tasks' | 'wallet' | 'profile' | 'guide';
type Vehicle = 'bike' | 'car' | 'bus' | 'lorry' | 'ship';
type ThemeMode = 'dark' | 'light';
type ThemeAccent = 'emerald' | 'blue' | 'purple' | 'orange' | 'rose';

type TripDetails = {
  vehicle: Vehicle;
  distance: number;
  startLocation: string;
  endLocation: string;
};

type Transaction = {
  id: string;
  type: 'travel' | 'ad' | 'referral' | 'withdrawal' | 'checkin';
  amount: number;
  date: string;
  description: string;
  tripDetails?: TripDetails;
};

type AppUser = {
  id: string;
  name: string;
  email?: string;
  phone?: string;
};

type CloudState = {
  user: AppUser;
  themeMode: ThemeMode;
  themeAccent: ThemeAccent;
  balance: number;
  totalDistance: number;
  todayEarnings: number;
  streakDays: number;
  lastCheckInDate: string | null;
  transactions: Transaction[];
};

const accentMap: Record<ThemeAccent, string> = {
  emerald: '#10b981',
  blue: '#3b82f6',
  purple: '#a855f7',
  orange: '#f97316',
  rose: '#f43f5e'
};

const vehicleRates: Record<Vehicle, number> = {
  bike: 0.5,
  car: 0.75,
  bus: 1,
  lorry: 1.25,
  ship: 2
};

const vehicleLabels: Record<Vehicle, string> = {
  bike: 'Bike',
  car: 'Car',
  bus: 'Bus',
  lorry: 'Lorry',
  ship: 'Ship'
};

const initialTransactions: Transaction[] = [
  {
    id: '1',
    type: 'travel',
    amount: 4.5,
    date: new Date(Date.now() - 3600000).toISOString(),
    description: 'Travel Reward (22.5 km)',
    tripDetails: {
      vehicle: 'bike',
      distance: 22.5,
      startLocation: 'Kondapur, Hyderabad',
      endLocation: 'Gachibowli, Hyderabad'
    }
  },
  {
    id: '2',
    type: 'ad',
    amount: 5,
    date: new Date(Date.now() - 86400000).toISOString(),
    description: 'Watched Rewarded Ad'
  }
];

function money(value: number) {
  return `Rs.${value.toFixed(2)}`;
}

function makeId() {
  return Math.random().toString(36).slice(2, 10);
}

function defaultCloudState(firebaseUser: FirebaseUser, fallback?: Partial<AppUser>): CloudState {
  return {
    user: {
      id: firebaseUser.uid,
      name: fallback?.name || 'Nisar Traveler',
      email: fallback?.email || firebaseUser.email || 'nisar@example.com',
      phone: fallback?.phone || '+91 00000 00000'
    },
    themeMode: 'dark',
    themeAccent: 'emerald',
    balance: 150.5,
    totalDistance: 45.2,
    todayEarnings: 12.4,
    streakDays: 3,
    lastCheckInDate: new Date(Date.now() - 86400000 * 2).toISOString(),
    transactions: initialTransactions
  };
}

function normalizeCloudState(data: Partial<CloudState>, firebaseUser: FirebaseUser): CloudState {
  const fallback = defaultCloudState(firebaseUser, data.user);
  return {
    user: { ...fallback.user, ...data.user, id: firebaseUser.uid },
    themeMode: data.themeMode || fallback.themeMode,
    themeAccent: data.themeAccent || fallback.themeAccent,
    balance: typeof data.balance === 'number' ? data.balance : fallback.balance,
    totalDistance: typeof data.totalDistance === 'number' ? data.totalDistance : fallback.totalDistance,
    todayEarnings: typeof data.todayEarnings === 'number' ? data.todayEarnings : fallback.todayEarnings,
    streakDays: typeof data.streakDays === 'number' ? data.streakDays : fallback.streakDays,
    lastCheckInDate: data.lastCheckInDate ?? fallback.lastCheckInDate,
    transactions: Array.isArray(data.transactions) ? data.transactions : fallback.transactions
  };
}

export default function App() {
  const [user, setUser] = useState<AppUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isBooting, setIsBooting] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [themeMode, setThemeMode] = useState<ThemeMode>('dark');
  const [themeAccent, setThemeAccent] = useState<ThemeAccent>('emerald');
  const [balance, setBalance] = useState(150.5);
  const [totalDistance, setTotalDistance] = useState(45.2);
  const [todayEarnings, setTodayEarnings] = useState(12.4);
  const [streakDays, setStreakDays] = useState(3);
  const [lastCheckInDate, setLastCheckInDate] = useState<string | null>(
    new Date(Date.now() - 86400000 * 2).toISOString()
  );
  const [transactions, setTransactions] = useState<Transaction[]>(initialTransactions);

  const accent = accentMap[themeAccent];
  const isLight = themeMode === 'light';
  const palette = useMemo(() => makePalette(accent, isLight), [accent, isLight]);

  const persistCloudState = async (updates: Partial<CloudState>, uid = firebaseUser?.uid) => {
    if (!uid) return;
    await setDoc(
      doc(db, 'users', uid),
      {
        ...updates,
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
  };

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (currentUser) => {
      setFirebaseUser(currentUser);

      if (!currentUser) {
        setUser(null);
        setIsBooting(false);
        return;
      }

      const userRef = doc(db, 'users', currentUser.uid);
      const unsubscribeDoc = onSnapshot(
        userRef,
        async (snapshot) => {
          if (!snapshot.exists()) {
            const initialState = defaultCloudState(currentUser);
            await setDoc(userRef, {
              ...initialState,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
            return;
          }

          const cloudState = normalizeCloudState(snapshot.data() as Partial<CloudState>, currentUser);
          setUser(cloudState.user);
          setThemeMode(cloudState.themeMode);
          setThemeAccent(cloudState.themeAccent);
          setBalance(cloudState.balance);
          setTotalDistance(cloudState.totalDistance);
          setTodayEarnings(cloudState.todayEarnings);
          setStreakDays(cloudState.streakDays);
          setLastCheckInDate(cloudState.lastCheckInDate);
          setTransactions(cloudState.transactions);
          setIsBooting(false);
        },
        (error) => {
          setIsBooting(false);
          Alert.alert('Firebase Error', error.message);
        }
      );

      return unsubscribeDoc;
    });

    return unsubscribeAuth;
  }, []);

  const addTransaction = (tx: Omit<Transaction, 'id' | 'date'>) => {
    const newTx: Transaction = {
      ...tx,
      id: makeId(),
      date: new Date().toISOString()
    };
    const nextTransactions = [newTx, ...transactions];
    const nextBalance = balance + (tx.type === 'withdrawal' ? -tx.amount : tx.amount);
    const nextTodayEarnings = tx.type !== 'withdrawal' ? todayEarnings + tx.amount : todayEarnings;
    setTransactions(nextTransactions);
    setBalance(nextBalance);
    setTodayEarnings(nextTodayEarnings);
    persistCloudState({
      balance: nextBalance,
      todayEarnings: nextTodayEarnings,
      transactions: nextTransactions
    }).catch((error) => Alert.alert('Save failed', error.message));
  };

  const updateTravelStats = (distance: number, earnings: number, tripDetails: TripDetails) => {
    const tripTransaction: Transaction = {
      id: makeId(),
      type: 'travel',
      amount: earnings,
      date: new Date().toISOString(),
      description: `Travel Reward (${distance.toFixed(2)} km)`,
      tripDetails
    };
    const nextTotalDistance = totalDistance + distance;
    const nextBalance = balance + earnings;
    const nextTodayEarnings = todayEarnings + earnings;
    const nextTransactions = [tripTransaction, ...transactions];
    setTotalDistance(nextTotalDistance);
    setBalance(nextBalance);
    setTodayEarnings(nextTodayEarnings);
    setTransactions(nextTransactions);
    persistCloudState({
      totalDistance: nextTotalDistance,
      balance: nextBalance,
      todayEarnings: nextTodayEarnings,
      transactions: nextTransactions
    }).catch((error) => Alert.alert('Save failed', error.message));
  };

  const claimDailyCheckIn = () => {
    const today = new Date().toDateString();
    const last = lastCheckInDate ? new Date(lastCheckInDate).toDateString() : null;
    if (today === last) return { success: false, streak: streakDays };

    const newStreak = streakDays + 1;
    const checkInDate = new Date().toISOString();
    const checkInTransaction: Transaction = {
      id: makeId(),
      type: 'checkin',
      amount: 2,
      date: checkInDate,
      description: `Daily Check-In (Day ${newStreak})`
    };
    const nextTransactions = [checkInTransaction, ...transactions];
    const nextBalance = balance + 2;
    const nextTodayEarnings = todayEarnings + 2;
    setStreakDays(newStreak);
    setLastCheckInDate(checkInDate);
    setBalance(nextBalance);
    setTodayEarnings(nextTodayEarnings);
    setTransactions(nextTransactions);
    persistCloudState({
      streakDays: newStreak,
      lastCheckInDate: checkInDate,
      balance: nextBalance,
      todayEarnings: nextTodayEarnings,
      transactions: nextTransactions
    }).catch((error) => Alert.alert('Save failed', error.message));
    return { success: true, streak: newStreak };
  };

  const handleLogin = async (newUser: AppUser) => {
    setIsSigningIn(true);
    try {
      const credential = firebaseUser ? { user: firebaseUser } : await signInAnonymously(auth);
      const uid = credential.user.uid;
      const cloudState = defaultCloudState(credential.user, newUser);
      cloudState.user = { ...cloudState.user, id: uid, name: newUser.name, email: newUser.email, phone: newUser.phone };
      await setDoc(
        doc(db, 'users', uid),
        {
          ...cloudState,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );
      setUser(cloudState.user);
      setActiveTab('home');
    } catch (error) {
      Alert.alert('Firebase login failed', error instanceof Error ? error.message : String(error));
    } finally {
      setIsSigningIn(false);
    }
  };

  const updateThemeMode = (mode: ThemeMode) => {
    setThemeMode(mode);
    persistCloudState({ themeMode: mode }).catch((error) => Alert.alert('Save failed', error.message));
  };

  const updateThemeAccent = (nextAccent: ThemeAccent) => {
    setThemeAccent(nextAccent);
    persistCloudState({ themeAccent: nextAccent }).catch((error) => Alert.alert('Save failed', error.message));
  };

  const updateUserProfile = (nextUser: AppUser | null) => {
    setUser(nextUser);
    if (nextUser) {
      persistCloudState({ user: nextUser }).catch((error) => Alert.alert('Save failed', error.message));
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setFirebaseUser(null);
  };

  if (isBooting) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
        <View style={styles.loadingScreen}>
          <ActivityIndicator color={accent} size="large" />
          <Text style={[styles.loadingText, { color: palette.muted }]}>Connecting to Firebase...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <LoginScreen
        palette={palette}
        accent={accent}
        isSigningIn={isSigningIn}
        onLogin={handleLogin}
      />
    );
  }

  const goTo = (tab: Tab) => setActiveTab(tab);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <StatusBar barStyle={isLight ? 'dark-content' : 'light-content'} />
      <View style={[styles.app, { backgroundColor: palette.bg }]}>
        <Glow color={accent} top={-80} left={-90} />
        <Glow color="#3b82f6" top={260} right={-110} opacity={0.16} />
        <Header
          activeTab={activeTab}
          balance={balance}
          accent={accent}
          palette={palette}
          onBack={() => setActiveTab('home')}
          onProfile={() => setActiveTab('profile')}
        />
        <ScrollView
          style={styles.main}
          contentContainerStyle={styles.mainContent}
          showsVerticalScrollIndicator={false}
        >
          {activeTab === 'home' && (
            <Dashboard
              palette={palette}
              accent={accent}
              balance={balance}
              totalDistance={totalDistance}
              todayEarnings={todayEarnings}
              streakDays={streakDays}
              goTo={goTo}
            />
          )}
          {activeTab === 'tracker' && (
            <Tracker
              palette={palette}
              accent={accent}
              updateTravelStats={updateTravelStats}
            />
          )}
          {activeTab === 'history' && (
            <HistoryScreen palette={palette} accent={accent} transactions={transactions} />
          )}
          {activeTab === 'tasks' && (
            <Tasks
              palette={palette}
              accent={accent}
              addTransaction={addTransaction}
              claimDailyCheckIn={claimDailyCheckIn}
              lastCheckInDate={lastCheckInDate}
              streakDays={streakDays}
            />
          )}
          {activeTab === 'wallet' && (
            <WalletScreen
              palette={palette}
              accent={accent}
              balance={balance}
              transactions={transactions}
              addTransaction={addTransaction}
            />
          )}
          {activeTab === 'profile' && (
            <Profile
              palette={palette}
              accent={accent}
              user={user}
              setUser={updateUserProfile}
              logout={logout}
              themeMode={themeMode}
              setThemeMode={updateThemeMode}
              themeAccent={themeAccent}
              setThemeAccent={updateThemeAccent}
              goTo={goTo}
            />
          )}
          {activeTab === 'guide' && <Guide palette={palette} accent={accent} />}
        </ScrollView>
        <BottomNav activeTab={activeTab} setActiveTab={setActiveTab} accent={accent} palette={palette} />
      </View>
    </SafeAreaView>
  );
}

function makePalette(accent: string, isLight: boolean) {
  return {
    bg: isLight ? '#f8fafc' : '#020617',
    card: isLight ? '#ffffff' : '#0f172a',
    card2: isLight ? '#f1f5f9' : '#111827',
    surface: isLight ? '#e2e8f0' : '#020617',
    border: isLight ? '#cbd5e1' : '#1e293b',
    text: isLight ? '#0f172a' : '#f8fafc',
    muted: isLight ? '#64748b' : '#94a3b8',
    faint: isLight ? '#94a3b8' : '#475569',
    accent,
    accentSoft: `${accent}22`
  };
}

type Palette = ReturnType<typeof makePalette>;

function LoginScreen({
  palette,
  accent,
  isSigningIn,
  onLogin
}: {
  palette: Palette;
  accent: string;
  isSigningIn: boolean;
  onLogin: (user: AppUser) => void;
}) {
  const [name, setName] = useState('Nisar Traveler');
  const [email, setEmail] = useState('nisar@example.com');

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.loginWrap}>
        <Glow color={accent} top={-70} left={-80} />
        <LinearGradient colors={['#14b8a6', accent, '#065f46']} style={styles.loginHero}>
          <View style={styles.logoBadge}>
            <Map color="#020617" size={30} strokeWidth={2.7} />
          </View>
          <Text style={styles.loginTitle}>TravelEarn</Text>
          <Text style={styles.loginText}>Track your journeys, earn rewards, and withdraw to UPI or bank.</Text>
        </LinearGradient>

        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Welcome back</Text>
          <Text style={[styles.bodyText, { color: palette.muted }]}>Continue with your traveler profile.</Text>
          <Field
            palette={palette}
            icon={<User color={palette.faint} size={18} />}
            value={name}
            onChangeText={setName}
            placeholder="Name"
          />
          <Field
            palette={palette}
            icon={<Mail color={palette.faint} size={18} />}
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            keyboardType="email-address"
          />
          <PrimaryButton
            accent={accent}
            label={isSigningIn ? 'Connecting...' : 'Continue'}
            icon={<ArrowRight color="#020617" size={18} />}
            onPress={() =>
              onLogin({
                id: 'local-user',
                name: name.trim() || 'Traveler',
                email: email.trim(),
                phone: '+91 00000 00000'
              })
            }
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Header({
  activeTab,
  balance,
  accent,
  palette,
  onBack,
  onProfile
}: {
  activeTab: Tab;
  balance: number;
  accent: string;
  palette: Palette;
  onBack: () => void;
  onProfile: () => void;
}) {
  const showBack = activeTab !== 'home';
  return (
    <View style={[styles.header, { backgroundColor: `${palette.card}ee`, borderBottomColor: palette.border }]}>
      <View style={styles.row}>
        <Pressable
          onPress={showBack ? onBack : undefined}
          style={[
            styles.headerIcon,
            showBack ? { backgroundColor: palette.card2, borderColor: palette.border } : { backgroundColor: accent }
          ]}
        >
          {showBack ? <ChevronLeft color={palette.text} size={22} /> : <Map color="#020617" size={21} />}
        </Pressable>
        <Text style={[styles.brand, { color: palette.text }]}>TravelEarn</Text>
      </View>
      <View style={styles.row}>
        <View style={[styles.balancePill, { backgroundColor: `${accent}18`, borderColor: `${accent}44` }]}>
          <Wallet color={accent} size={15} />
          <Text style={[styles.balanceText, { color: accent }]}>{money(balance)}</Text>
        </View>
        <Pressable onPress={onProfile} style={[styles.headerIcon, { backgroundColor: palette.card2, borderColor: palette.border }]}>
          <User color={activeTab === 'profile' ? accent : palette.muted} size={20} />
        </Pressable>
      </View>
    </View>
  );
}

function Dashboard({
  palette,
  accent,
  balance,
  totalDistance,
  todayEarnings,
  streakDays,
  goTo
}: {
  palette: Palette;
  accent: string;
  balance: number;
  totalDistance: number;
  todayEarnings: number;
  streakDays: number;
  goTo: (tab: Tab) => void;
}) {
  return (
    <View style={styles.screen}>
      <LinearGradient colors={['#14b8a6', accent, '#065f46']} style={styles.heroCard}>
        <Text style={styles.heroKicker}>Total Balance</Text>
        <Text style={styles.heroMoney}>{money(balance)}</Text>
        <View style={styles.heroStats}>
          <Metric icon={<Zap color="#fff" size={14} />} label="Today's Earnings" value={`+${money(todayEarnings)}`} />
          <View style={styles.verticalLine} />
          <Metric icon={<MapPin color="#fff" size={14} />} label="Total Distance" value={`${totalDistance.toFixed(1)} km`} />
        </View>
      </LinearGradient>

      <View style={[styles.cardRow, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.row}>
          <View style={[styles.iconBubble, { backgroundColor: '#f9731622', borderColor: '#f9731644' }]}>
            <Flame color="#f97316" size={28} />
            <View style={styles.streakDot}>
              <Text style={styles.streakDotText}>{streakDays}</Text>
            </View>
          </View>
          <View>
            <Text style={[styles.cardTitle, { color: palette.text }]}>{streakDays} Day Streak!</Text>
            <Text style={[styles.smallText, { color: palette.muted }]}>Travel tomorrow to keep it hot</Text>
          </View>
        </View>
        <View style={[styles.levelBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Trophy color="#facc15" size={20} />
          <Text style={styles.levelText}>Silver</Text>
        </View>
      </View>

      <View style={styles.twoCol}>
        <ActionTile palette={palette} accent={accent} icon={<MapPin color={accent} size={25} />} label="Start Travel" onPress={() => goTo('tracker')} />
        <ActionTile palette={palette} accent="#2dd4bf" icon={<Gift color="#2dd4bf" size={25} />} label="Watch Ads" onPress={() => goTo('tasks')} />
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            <UsersIcon color={accent} />
            <Text style={[styles.cardTitle, { color: palette.text }]}>Refer & Earn Rs.10</Text>
          </View>
        </View>
        <Text style={[styles.bodyText, { color: palette.muted }]}>Invite friends and earn when they complete their first active trip.</Text>
        <SecondaryButton palette={palette} accent={accent} label="Share Referral Link" onPress={() => Alert.alert('Referral', 'Referral link ready to share.')} />
      </View>

      <View>
        <View style={styles.rowBetween}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Recent Activity</Text>
          <Pressable onPress={() => goTo('wallet')}>
            <Text style={[styles.link, { color: accent }]}>View All</Text>
          </Pressable>
        </View>
        <View style={[styles.cardRow, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <View style={styles.row}>
            <View style={[styles.iconBubble, { backgroundColor: `${accent}18`, borderColor: `${accent}33` }]}>
              <ArrowDownToLine color={accent} size={21} />
            </View>
            <View>
              <Text style={[styles.itemTitle, { color: palette.text }]}>Travel Reward</Text>
              <Text style={[styles.smallText, { color: palette.faint }]}>Today, 10:30 AM</Text>
            </View>
          </View>
          <Text style={[styles.amountPositive, { color: accent }]}>+Rs.4.50</Text>
        </View>
      </View>
    </View>
  );
}

function Tracker({
  palette,
  accent,
  updateTravelStats
}: {
  palette: Palette;
  accent: string;
  updateTravelStats: (distance: number, earnings: number, details: TripDetails) => void;
}) {
  const [vehicle, setVehicle] = useState<Vehicle>('bike');
  const [startLocation, setStartLocation] = useState('Kondapur, Hyderabad');
  const [endLocation, setEndLocation] = useState('Gachibowli, Hyderabad');
  const [isTracking, setIsTracking] = useState(false);
  const [distance, setDistance] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const earnings = distance * vehicleRates[vehicle];

  useEffect(() => {
    if (!isTracking) return;
    intervalRef.current = setInterval(() => {
      setDistance((current) => current + 0.21 + Math.random() * 0.18);
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isTracking]);

  const completeTrip = () => {
    if (distance < 0.1) {
      Alert.alert('Trip too short', 'Track at least a little distance before completing the journey.');
      return;
    }
    setIsTracking(false);
    updateTravelStats(distance, earnings, { vehicle, distance, startLocation, endLocation });
    Alert.alert('Journey completed', `${money(earnings)} added for ${distance.toFixed(2)} km.`);
    setDistance(0);
  };

  return (
    <View style={styles.screen}>
      <LinearGradient colors={['#0f172a', '#164e63']} style={styles.mapCard}>
        <View style={styles.mapGrid}>
          <View style={[styles.routePin, { backgroundColor: accent, top: 44, left: 54 }]} />
          <View style={[styles.routeLine, { backgroundColor: `${accent}77` }]} />
          <View style={[styles.routePin, { backgroundColor: '#f59e0b', bottom: 48, right: 62 }]} />
        </View>
        <View style={styles.mapOverlay}>
          <NavigationIcon color={accent} />
          <Text style={styles.mapTitle}>{isTracking ? 'Tracking Active' : 'Ready to Track'}</Text>
          <Text style={styles.mapSub}>{distance.toFixed(2)} km | {money(earnings)}</Text>
        </View>
      </LinearGradient>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>Vehicle Type</Text>
        <View style={styles.vehicleGrid}>
          {(['bike', 'car', 'bus', 'lorry', 'ship'] as Vehicle[]).map((item) => (
            <Pressable
              key={item}
              onPress={() => setVehicle(item)}
              style={[
                styles.vehicleChip,
                { backgroundColor: item === vehicle ? `${accent}22` : palette.surface, borderColor: item === vehicle ? accent : palette.border }
              ]}
            >
              {vehicleIcon(item, item === vehicle ? accent : palette.muted)}
              <Text style={[styles.vehicleText, { color: item === vehicle ? accent : palette.muted }]}>{vehicleLabels[item]}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Field palette={palette} icon={<MapPin color={accent} size={18} />} value={startLocation} onChangeText={setStartLocation} placeholder="Start location" />
        <Field palette={palette} icon={<MapPin color="#f59e0b" size={18} />} value={endLocation} onChangeText={setEndLocation} placeholder="End location" />
        <View style={styles.twoCol}>
          <StatBox palette={palette} label="Rate" value={`${money(vehicleRates[vehicle])}/km`} />
          <StatBox palette={palette} label="Live Earnings" value={money(earnings)} />
        </View>
        <PrimaryButton
          accent={isTracking ? '#ef4444' : accent}
          label={isTracking ? 'Stop Tracking' : 'Start Tracking'}
          icon={<PlayCircle color="#020617" size={18} />}
          onPress={() => setIsTracking((current) => !current)}
        />
        <SecondaryButton palette={palette} accent={accent} label="Complete Trip" onPress={completeTrip} />
      </View>
    </View>
  );
}

function HistoryScreen({ palette, accent, transactions }: { palette: Palette; accent: string; transactions: Transaction[] }) {
  const travelHistory = transactions.filter((tx) => tx.type === 'travel' && tx.tripDetails);

  return (
    <View style={styles.screen}>
      <ScreenBanner palette={palette} accent={accent} icon={<History color={accent} size={25} />} title="Travel Logs" subtitle="Review your past explorations, vehicles, and expedition earnings." />
      {travelHistory.length === 0 ? (
        <EmptyState palette={palette} icon={<MapPin color={palette.faint} size={44} />} title="No Expeditions Yet" text="Your completed journeys will be archived securely right here." />
      ) : (
        travelHistory.map((trip) => (
          <View key={trip.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.rowBetween}>
              <View style={styles.row}>
                <View style={[styles.iconBubble, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  {vehicleIcon(trip.tripDetails!.vehicle, accent)}
                </View>
                <View>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>{vehicleLabels[trip.tripDetails!.vehicle]} Voyage</Text>
                  <Text style={[styles.smallText, { color: palette.faint }]}>{format(new Date(trip.date), 'MMM d, yyyy - h:mm a')}</Text>
                </View>
              </View>
            </View>
            <View style={[styles.metricPanel, { backgroundColor: palette.surface, borderColor: `${accent}33` }]}>
              <Metric label="Total Distance" value={`${trip.tripDetails!.distance.toFixed(1)} km`} />
              <View style={[styles.verticalLine, { backgroundColor: palette.border }]} />
              <Metric label="Earnings" value={money(trip.amount)} valueColor={accent} />
            </View>
            <RouteLine palette={palette} accent={accent} start={trip.tripDetails!.startLocation} end={trip.tripDetails!.endLocation} />
          </View>
        ))
      )}
    </View>
  );
}

function Tasks({
  palette,
  accent,
  addTransaction,
  claimDailyCheckIn,
  lastCheckInDate,
  streakDays
}: {
  palette: Palette;
  accent: string;
  addTransaction: (tx: Omit<Transaction, 'id' | 'date'>) => void;
  claimDailyCheckIn: () => { success: boolean; streak: number };
  lastCheckInDate: string | null;
  streakDays: number;
}) {
  const [isWatching, setIsWatching] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);

  useEffect(() => {
    if (!isWatching || timeLeft <= 0) return;
    const timer = setTimeout(() => setTimeLeft((current) => current - 1), 1000);
    return () => clearTimeout(timer);
  }, [isWatching, timeLeft]);

  useEffect(() => {
    if (isWatching && timeLeft === 0) {
      setIsWatching(false);
      addTransaction({ type: 'ad', amount: 5, description: 'Watched Rewarded Ad' });
      Alert.alert('Transmission Complete!', 'Rs.5.00 added to your vault.');
    }
  }, [isWatching, timeLeft, addTransaction]);

  const todayStr = new Date().toDateString();
  const isCheckedIn = lastCheckInDate ? new Date(lastCheckInDate).toDateString() === todayStr : false;

  return (
    <View style={styles.screen}>
      <LinearGradient colors={['#14b8a6', accent, '#065f46']} style={styles.heroSmall}>
        <Sparkles color="#fff" size={38} style={styles.heroCornerIcon} />
        <View style={styles.row}>
          <View style={styles.whiteIcon}>
            <Gift color="#fff" size={24} />
          </View>
          <Text style={styles.bannerTitle}>Bounty Board</Text>
        </View>
        <Text style={styles.bannerText}>Secure extra credits by completing broadcast missions and daily check-ins.</Text>
      </LinearGradient>

      <Text style={[styles.overline, { color: palette.faint }]}>Active Contracts</Text>
      <TaskCard
        palette={palette}
        accent={accent}
        icon={<PlayCircle color="#2dd4bf" size={25} />}
        title="Broadcast Sync"
        subtitle="15 seconds"
        reward="+Rs.5.00"
        buttonLabel={isWatching ? `${timeLeft}s` : 'INITIATE'}
        disabled={isWatching}
        onPress={() => {
          setIsWatching(true);
          setTimeLeft(15);
        }}
      />
      <TaskCard
        palette={palette}
        accent="#3b82f6"
        icon={<CheckCircle2 color={isCheckedIn ? palette.faint : '#60a5fa'} size={25} />}
        title="Daily Validation"
        subtitle={isCheckedIn ? 'Returns tomorrow' : `Current streak: ${streakDays}`}
        reward="+Rs.2.00"
        buttonLabel={isCheckedIn ? 'CLAIMED' : 'CLAIM'}
        disabled={isCheckedIn}
        onPress={() => {
          const result = claimDailyCheckIn();
          if (result.success) Alert.alert('Daily Check-in Claimed!', `Rs.2.00 added. Streak: ${result.streak} days.`);
        }}
      />

      <Modal visible={isWatching} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={styles.countdownPill}>
            <Clock color={accent} size={17} />
            <Text style={[styles.countdownText, { color: accent }]}>00:{String(timeLeft).padStart(2, '0')}</Text>
          </View>
          <PlayCircle color="#2dd4bf" size={96} />
          <Text style={styles.overlayTitle}>Transmitting Secure Data</Text>
          <Text style={styles.overlayText}>Maintain connection to receive your payload...</Text>
        </View>
      </Modal>
    </View>
  );
}

function WalletScreen({
  palette,
  accent,
  balance,
  transactions,
  addTransaction
}: {
  palette: Palette;
  accent: string;
  balance: number;
  transactions: Transaction[];
  addTransaction: (tx: Omit<Transaction, 'id' | 'date'>) => void;
}) {
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [method, setMethod] = useState<'bank' | 'upi'>('bank');
  const [amount, setAmount] = useState('');
  const [upiId, setUpiId] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const minWithdrawal = 500;

  const submit = () => {
    const numericAmount = Number(amount);
    if (!numericAmount || numericAmount < minWithdrawal) {
      Alert.alert('Minimum withdrawal', `Minimum withdrawal amount is ${money(minWithdrawal)}.`);
      return;
    }
    if (numericAmount > balance) {
      Alert.alert('Insufficient balance', 'You do not have enough balance for this withdrawal.');
      return;
    }
    if (method === 'upi' && !upiId.includes('@')) {
      Alert.alert('Invalid UPI', 'Please enter a valid UPI ID.');
      return;
    }
    if (method === 'bank' && (!accountHolder.trim() || !accountNumber.trim() || ifscCode.trim().length !== 11)) {
      Alert.alert('Bank details required', 'Please fill account holder, account number, and valid 11-character IFSC.');
      return;
    }
    const description = method === 'upi' ? `Withdrawal to UPI (${upiId})` : `Withdrawal to Bank (A/c ...${accountNumber.slice(-4)})`;
    addTransaction({ type: 'withdrawal', amount: numericAmount, description });
    setIsWithdrawing(false);
    setAmount('');
    setUpiId('');
    setAccountHolder('');
    setAccountNumber('');
    setIfscCode('');
    Alert.alert('Withdrawal initiated', `${money(numericAmount)} extracted from vault.`);
  };

  return (
    <View style={styles.screen}>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.row}>
          <View style={[styles.iconBubble, { backgroundColor: palette.card2, borderColor: palette.border }]}>
            <Wallet color={palette.muted} size={22} />
          </View>
          <Text style={[styles.overline, { color: palette.muted }]}>Available Vault Balance</Text>
        </View>
        <Text style={[styles.walletAmount, { color: palette.text }]}>{money(balance)}</Text>
        <PrimaryButton accent={accent} label="EXTRACT FUNDS" icon={<ArrowDownToLine color="#020617" size={18} />} onPress={() => setIsWithdrawing(true)} />
        <View style={[styles.notice, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <AlertCircle color={accent} size={17} />
          <Text style={[styles.noticeText, { color: palette.muted }]}>Minimum extraction is {money(minWithdrawal)}. Network processing takes 24-48 cycles.</Text>
        </View>
      </View>

      <View style={styles.row}>
        <History color={palette.faint} size={17} />
        <Text style={[styles.overline, { color: palette.muted }]}>Financial Ledger</Text>
      </View>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border, padding: 0 }]}>
        {transactions.map((tx) => (
          <View key={tx.id} style={[styles.ledgerRow, { borderBottomColor: palette.border }]}>
            <View style={styles.rowFlex}>
              <View style={[styles.iconBubble, { backgroundColor: tx.type === 'withdrawal' ? '#ef444422' : `${accent}18`, borderColor: tx.type === 'withdrawal' ? '#ef444444' : `${accent}33` }]}>
                {tx.type === 'withdrawal' ? <ArrowUpRight color="#ef4444" size={20} /> : <ArrowDownToLine color={accent} size={20} />}
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.itemTitle, { color: palette.text }]} numberOfLines={2}>{tx.description}</Text>
                <Text style={[styles.smallText, { color: palette.faint }]}>{format(new Date(tx.date), 'MMM d, yyyy - h:mm a')}</Text>
              </View>
            </View>
            <Text style={[styles.txAmount, { color: tx.type === 'withdrawal' ? '#ef4444' : accent }]}>
              {tx.type === 'withdrawal' ? '-' : '+'}{money(tx.amount)}
            </Text>
          </View>
        ))}
      </View>

      <Modal visible={isWithdrawing} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Extract Funds</Text>
              <Pressable onPress={() => setIsWithdrawing(false)} style={[styles.smallIconButton, { backgroundColor: palette.card2 }]}>
                <X color={palette.text} size={18} />
              </Pressable>
            </View>
            <View style={[styles.segment, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <SegmentButton active={method === 'bank'} icon={<Landmark color={method === 'bank' ? accent : palette.faint} size={16} />} label="Bank" palette={palette} accent={accent} onPress={() => setMethod('bank')} />
              <SegmentButton active={method === 'upi'} icon={<Smartphone color={method === 'upi' ? accent : palette.faint} size={16} />} label="UPI" palette={palette} accent={accent} onPress={() => setMethod('upi')} />
            </View>
            <Field palette={palette} value={amount} onChangeText={setAmount} placeholder={`Min. ${money(minWithdrawal)}`} keyboardType="numeric" />
            {method === 'bank' ? (
              <>
                <Field palette={palette} value={accountHolder} onChangeText={setAccountHolder} placeholder="Account holder name" />
                <Field palette={palette} value={accountNumber} onChangeText={(value) => setAccountNumber(value.replace(/\D/g, ''))} placeholder="Account number" keyboardType="numeric" />
                <Field palette={palette} value={ifscCode} onChangeText={(value) => setIfscCode(value.toUpperCase())} placeholder="IFSC code" maxLength={11} />
              </>
            ) : (
              <Field palette={palette} value={upiId} onChangeText={setUpiId} placeholder="example@upi" />
            )}
            <View style={styles.twoCol}>
              <SecondaryButton palette={palette} accent={palette.muted} label="ABORT" onPress={() => setIsWithdrawing(false)} />
              <PrimaryButton accent={accent} label="CONFIRM" onPress={submit} />
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

function Profile({
  palette,
  accent,
  user,
  setUser,
  logout,
  themeMode,
  setThemeMode,
  themeAccent,
  setThemeAccent,
  goTo
}: {
  palette: Palette;
  accent: string;
  user: AppUser;
  setUser: (user: AppUser | null) => void;
  logout: () => Promise<void>;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  themeAccent: ThemeAccent;
  setThemeAccent: (accent: ThemeAccent) => void;
  goTo: (tab: Tab) => void;
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(user.name);
  const [editEmail, setEditEmail] = useState(user.email || '');
  const [editPhone, setEditPhone] = useState(user.phone || '');
  const [pushEnabled, setPushEnabled] = useState(false);

  return (
    <View style={styles.screen}>
      <Text style={[styles.pageTitle, { color: palette.text }]}>Profile Settings</Text>
      <View style={[styles.cardRow, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.row}>
          <View style={[styles.avatar, { borderColor: `${accent}66`, backgroundColor: palette.card2 }]}>
            <User color={accent} size={32} />
          </View>
          <View style={styles.flex1}>
            <Text style={[styles.profileName, { color: palette.text }]}>{user.name}</Text>
            {!!user.email && <InfoLine icon={<Mail color={palette.muted} size={14} />} text={user.email} palette={palette} />}
            {!!user.phone && <InfoLine icon={<Phone color={palette.muted} size={14} />} text={user.phone} palette={palette} />}
          </View>
        </View>
      </View>

      <Text style={[styles.overline, { color: palette.faint }]}>Account</Text>
      <MenuButton palette={palette} accent={accent} icon={<Edit3 color={accent} size={20} />} label="Edit Profile" onPress={() => setIsEditing(true)} />
      <MenuButton palette={palette} accent="#60a5fa" icon={<Shield color="#60a5fa" size={20} />} label="Privacy & Security" onPress={() => Alert.alert('Privacy & Security', 'Privacy settings are ready for native expansion.')} />
      <MenuButton
        palette={palette}
        accent={pushEnabled ? accent : palette.faint}
        icon={<Bell color={pushEnabled ? accent : palette.faint} size={20} />}
        label={pushEnabled ? 'Notifications Enabled' : 'Notifications Disabled'}
        onPress={() => {
          setPushEnabled((current) => !current);
          Alert.alert('Notifications', pushEnabled ? 'Notifications disabled.' : 'Notifications enabled.');
        }}
      />

      <Text style={[styles.overline, { color: palette.faint }]}>Appearance</Text>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.rowBetween}>
          <View style={styles.row}>
            {themeMode === 'dark' ? <Moon color={accent} size={22} /> : <Sun color={accent} size={22} />}
            <Text style={[styles.itemTitle, { color: palette.text }]}>{themeMode === 'dark' ? 'Dark Mode' : 'Light Mode'}</Text>
          </View>
          <Pressable onPress={() => setThemeMode(themeMode === 'dark' ? 'light' : 'dark')} style={[styles.switchTrack, { backgroundColor: themeMode === 'dark' ? accent : palette.faint }]}>
            <View style={[styles.switchKnob, themeMode === 'dark' && styles.switchKnobOn]} />
          </Pressable>
        </View>
        <View style={[styles.divider, { backgroundColor: palette.border }]} />
        <View style={styles.row}>
          <Palette color={palette.faint} size={18} />
          <Text style={[styles.itemTitle, { color: palette.text }]}>Brand Color</Text>
        </View>
        <View style={styles.swatches}>
          {(Object.keys(accentMap) as ThemeAccent[]).map((item) => (
            <Pressable
              key={item}
              onPress={() => setThemeAccent(item)}
              style={[
                styles.swatch,
                { backgroundColor: accentMap[item], borderColor: themeAccent === item ? palette.text : palette.border },
                themeAccent === item && styles.swatchActive
              ]}
            />
          ))}
        </View>
      </View>

      <Text style={[styles.overline, { color: palette.faint }]}>App Info</Text>
      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <View style={styles.rowFlex}>
          <Info color={accent} size={22} />
          <View style={styles.flex1}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>About this application</Text>
            <Text style={[styles.bodyText, { color: palette.muted }]}>TravelEarn tracks daily commutes and journeys, turning your kilometers into rewards.</Text>
          </View>
        </View>
        <SecondaryButton palette={palette} accent="#60a5fa" label="User Guide" onPress={() => goTo('guide')} />
      </View>

      <Pressable
        onPress={() => Alert.alert('Log Out', 'Are you sure you want to log out?', [{ text: 'Cancel' }, { text: 'Yes, Log Out', onPress: logout, style: 'destructive' }])}
        style={styles.logoutButton}
      >
        <LogOut color="#ef4444" size={20} />
        <Text style={styles.logoutText}>Log Out This Account</Text>
      </Pressable>

      <Modal visible={isEditing} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.modalCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>Edit Profile</Text>
              <Pressable onPress={() => setIsEditing(false)} style={[styles.smallIconButton, { backgroundColor: palette.card2 }]}>
                <X color={palette.text} size={18} />
              </Pressable>
            </View>
            <Field palette={palette} icon={<User color={palette.faint} size={18} />} value={editName} onChangeText={setEditName} placeholder="Your Name" />
            <Field palette={palette} icon={<Mail color={palette.faint} size={18} />} value={editEmail} onChangeText={setEditEmail} placeholder="you@example.com" />
            <Field palette={palette} icon={<Phone color={palette.faint} size={18} />} value={editPhone} onChangeText={setEditPhone} placeholder="+91 00000 00000" />
            <PrimaryButton
              accent={accent}
              label="Save Changes"
              icon={<Save color="#020617" size={18} />}
              onPress={() => {
                setUser({ ...user, name: editName, email: editEmail, phone: editPhone });
                setIsEditing(false);
              }}
            />
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

function Guide({ palette, accent }: { palette: Palette; accent: string }) {
  return (
    <View style={styles.screen}>
      <Text style={[styles.guideTitle, { color: palette.text }]}>How to TravelEarn</Text>
      <Text style={[styles.guideSub, { color: palette.muted }]}>Master the app and maximize your rewards</Text>
      <GuideSection
        palette={palette}
        color="#3b82f6"
        icon={<NavigationIcon color="#fff" />}
        title="1. Tracking Commutes"
        subtitle="Every kilometer counts"
        body="Choose a vehicle, enter your route, and start tracking. Your distance is converted into points based on the vehicle multiplier."
      />
      <GuideSection
        palette={palette}
        color={accent}
        icon={<Zap color="#020617" size={24} />}
        title="2. Earning Rewards"
        subtitle="Maximize your daily income"
        body="Travel rewards, ad tasks, and daily check-ins all increase your vault balance."
      />
      <GuideSection
        palette={palette}
        color="#a855f7"
        icon={<Wallet color="#fff" size={24} />}
        title="3. Withdrawals"
        subtitle="Get money directly"
        body="Open the wallet, choose bank or UPI, enter your details, and submit once your balance reaches the minimum threshold."
      />
    </View>
  );
}

function BottomNav({
  activeTab,
  setActiveTab,
  accent,
  palette
}: {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  accent: string;
  palette: Palette;
}) {
  const items: { tab: Tab; label: string; icon: React.ReactNode }[] = [
    { tab: 'home', label: 'Home', icon: <Home /> },
    { tab: 'tracker', label: 'Tracker', icon: <Map /> },
    { tab: 'history', label: 'History', icon: <History /> },
    { tab: 'tasks', label: 'Tasks', icon: <CheckCircle2 /> },
    { tab: 'wallet', label: 'Wallet', icon: <Wallet /> }
  ];

  return (
    <View style={styles.navWrap}>
      <View style={[styles.nav, { backgroundColor: `${palette.card}f2`, borderColor: palette.border }]}>
        {items.map((item) => {
          const isActive = activeTab === item.tab;
          return (
            <Pressable key={item.tab} onPress={() => setActiveTab(item.tab)} style={styles.navItem}>
              <View style={[styles.navIcon, { backgroundColor: isActive ? accent : 'transparent' }]}>
                {React.cloneElement(item.icon as React.ReactElement, {
                  color: isActive ? '#020617' : palette.faint,
                  size: 21,
                  strokeWidth: isActive ? 2.8 : 2
                })}
              </View>
              <Text style={[styles.navLabel, { color: isActive ? accent : 'transparent' }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Field({
  palette,
  icon,
  ...props
}: {
  palette: Palette;
  icon?: React.ReactNode;
} & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={[styles.inputWrap, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      {icon}
      <TextInput
        {...props}
        placeholderTextColor={palette.faint}
        style={[styles.input, { color: palette.text }]}
      />
    </View>
  );
}

function PrimaryButton({ accent, label, onPress, icon }: { accent: string; label: string; onPress: () => void; icon?: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} style={[styles.primaryButton, { backgroundColor: accent }]}>
      {icon}
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

function SecondaryButton({ palette, accent, label, onPress }: { palette: Palette; accent: string; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.secondaryButton, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Text style={[styles.secondaryButtonText, { color: accent }]}>{label}</Text>
    </Pressable>
  );
}

function Metric({ label, value, icon, valueColor }: { label: string; value: string; icon?: React.ReactNode; valueColor?: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <View style={styles.rowCenter}>
        {icon}
        <Text style={[styles.metricValue, valueColor ? { color: valueColor } : undefined]}>{value}</Text>
      </View>
    </View>
  );
}

function StatBox({ palette, label, value }: { palette: Palette; label: string; value: string }) {
  return (
    <View style={[styles.statBox, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Text style={[styles.smallText, { color: palette.faint }]}>{label}</Text>
      <Text style={[styles.itemTitle, { color: palette.text }]}>{value}</Text>
    </View>
  );
}

function ActionTile({ palette, accent, icon, label, onPress }: { palette: Palette; accent: string; icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.actionTile, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={[styles.iconBubble, { backgroundColor: `${accent}18`, borderColor: `${accent}33` }]}>{icon}</View>
      <Text style={[styles.itemTitle, { color: palette.text }]}>{label}</Text>
    </Pressable>
  );
}

function ScreenBanner({ palette, accent, icon, title, subtitle }: { palette: Palette; accent: string; icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <View style={[styles.banner, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={styles.row}>
        <View style={[styles.iconBubble, { backgroundColor: `${accent}18`, borderColor: `${accent}33` }]}>{icon}</View>
        <Text style={[styles.bannerDarkTitle, { color: palette.text }]}>{title}</Text>
      </View>
      <Text style={[styles.bodyText, { color: palette.muted }]}>{subtitle}</Text>
    </View>
  );
}

function EmptyState({ palette, icon, title, text }: { palette: Palette; icon: React.ReactNode; title: string; text: string }) {
  return (
    <View style={[styles.empty, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={[styles.emptyIcon, { backgroundColor: palette.surface, borderColor: palette.border }]}>{icon}</View>
      <Text style={[styles.cardTitle, { color: palette.text }]}>{title}</Text>
      <Text style={[styles.bodyText, { color: palette.muted, textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

function RouteLine({ palette, accent, start, end }: { palette: Palette; accent: string; start: string; end: string }) {
  return (
    <View style={styles.routeWrap}>
      <View style={[styles.routeStem, { backgroundColor: palette.border }]} />
      <RoutePoint color={accent} label="Departure" text={start || 'Unknown Origin'} palette={palette} />
      <RoutePoint color="#f59e0b" label="Destination" text={end || 'Unknown Destination'} palette={palette} />
    </View>
  );
}

function RoutePoint({ color, label, text, palette }: { color: string; label: string; text: string; palette: Palette }) {
  return (
    <View style={styles.routePoint}>
      <View style={[styles.routeDot, { backgroundColor: color, borderColor: palette.card }]} />
      <View>
        <Text style={[styles.routeLabel, { color }]}>{label}</Text>
        <Text style={[styles.itemTitle, { color: palette.text }]}>{text}</Text>
      </View>
    </View>
  );
}

function TaskCard({
  palette,
  accent,
  icon,
  title,
  subtitle,
  reward,
  buttonLabel,
  disabled,
  onPress
}: {
  palette: Palette;
  accent: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  reward: string;
  buttonLabel: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={[styles.cardRow, { backgroundColor: palette.card, borderColor: palette.border, opacity: disabled ? 0.65 : 1 }]}>
      <View style={styles.rowFlex}>
        <View style={[styles.iconBubble, { backgroundColor: `${accent}18`, borderColor: `${accent}33` }]}>{icon}</View>
        <View>
          <Text style={[styles.cardTitle, { color: palette.text }]}>{title}</Text>
          <Text style={[styles.smallText, { color: palette.faint }]}>{subtitle.toUpperCase()}</Text>
        </View>
      </View>
      <View style={styles.alignEnd}>
        <Text style={[styles.amountPositive, { color: accent }]}>{reward}</Text>
        <Pressable disabled={disabled} onPress={onPress} style={[styles.miniButton, { backgroundColor: disabled ? palette.surface : accent }]}>
          <Text style={[styles.miniButtonText, { color: disabled ? palette.faint : '#020617' }]}>{buttonLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function SegmentButton({ active, icon, label, palette, accent, onPress }: { active: boolean; icon: React.ReactNode; label: string; palette: Palette; accent: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.segmentButton, active && { backgroundColor: palette.card2, borderColor: palette.border }]}>
      {icon}
      <Text style={[styles.segmentText, { color: active ? accent : palette.faint }]}>{label}</Text>
    </Pressable>
  );
}

function MenuButton({ palette, accent, icon, label, onPress }: { palette: Palette; accent: string; icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.menuButton, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={styles.row}>
        <View style={[styles.menuIcon, { backgroundColor: `${accent}18` }]}>{icon}</View>
        <Text style={[styles.itemTitle, { color: palette.text }]}>{label}</Text>
      </View>
      <ChevronRight color={palette.faint} size={20} />
    </Pressable>
  );
}

function GuideSection({ palette, color, icon, title, subtitle, body }: { palette: Palette; color: string; icon: React.ReactNode; title: string; subtitle: string; body: string }) {
  return (
    <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={styles.row}>
        <View style={[styles.guideIcon, { backgroundColor: color }]}>{icon}</View>
        <View style={styles.flex1}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>{title}</Text>
          <Text style={[styles.smallText, { color: palette.muted }]}>{subtitle}</Text>
        </View>
      </View>
      <Text style={[styles.bodyText, { color: palette.muted }]}>{body}</Text>
      <View style={styles.guideCheck}>
        <CheckCircle color={color} size={18} />
        <Text style={[styles.itemTitle, { color: palette.text }]}>Ready in the native app</Text>
      </View>
    </View>
  );
}

function InfoLine({ icon, text, palette }: { icon: React.ReactNode; text: string; palette: Palette }) {
  return (
    <View style={styles.infoLine}>
      {icon}
      <Text style={[styles.smallText, { color: palette.muted }]}>{text}</Text>
    </View>
  );
}

function vehicleIcon(vehicle: Vehicle, color: string) {
  const props = { color, size: 21 };
  if (vehicle === 'bike') return <Bike {...props} />;
  if (vehicle === 'car') return <Car {...props} />;
  if (vehicle === 'bus') return <Bus {...props} />;
  if (vehicle === 'lorry') return <Truck {...props} />;
  return <Ship {...props} />;
}

function Glow({ color, top, left, right, opacity = 0.22 }: { color: string; top: number; left?: number; right?: number; opacity?: number }) {
  return <View pointerEvents="none" style={[styles.glow, { backgroundColor: color, top, left, right, opacity }]} />;
}

function UsersIcon({ color }: { color: string }) {
  return <User color={color} size={20} />;
}

function NavigationIcon({ color }: { color: string }) {
  return <MapPin color={color} size={24} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  app: { flex: 1, position: 'relative' },
  loadingScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  loadingText: { fontSize: 14, fontWeight: '800' },
  main: { flex: 1 },
  mainContent: { padding: 16, paddingBottom: 124, maxWidth: 520, width: '100%', alignSelf: 'center' },
  screen: { gap: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowFlex: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  alignEnd: { alignItems: 'flex-end', gap: 8 },
  flex1: { flex: 1 },
  glow: { position: 'absolute', width: 260, height: 260, borderRadius: 130 },
  header: { minHeight: 64, paddingHorizontal: 16, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 },
  headerIcon: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  brand: { fontSize: 24, fontWeight: '900' },
  balancePill: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 6 },
  balanceText: { fontSize: 13, fontWeight: '900' },
  heroCard: { borderRadius: 26, padding: 22, overflow: 'hidden' },
  heroKicker: { color: '#d1fae5', fontSize: 13, fontWeight: '700', marginBottom: 4 },
  heroMoney: { color: '#fff', fontSize: 38, fontWeight: '900', marginBottom: 20 },
  heroStats: { backgroundColor: '#00000033', borderColor: '#ffffff22', borderWidth: 1, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around' },
  metric: { alignItems: 'center', flex: 1 },
  metricLabel: { color: '#d1fae5aa', fontSize: 11, fontWeight: '700', marginBottom: 5 },
  metricValue: { color: '#fff', fontSize: 15, fontWeight: '900' },
  verticalLine: { width: 1, height: 38, backgroundColor: '#ffffff33' },
  card: { borderWidth: 1, borderRadius: 24, padding: 18, gap: 14 },
  cardRow: { borderWidth: 1, borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '900' },
  itemTitle: { fontSize: 14, fontWeight: '800' },
  sectionTitle: { fontSize: 18, fontWeight: '900' },
  pageTitle: { fontSize: 26, fontWeight: '900' },
  bodyText: { fontSize: 14, lineHeight: 21 },
  smallText: { fontSize: 12, fontWeight: '600', marginTop: 3 },
  overline: { fontSize: 12, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1 },
  link: { fontSize: 14, fontWeight: '800' },
  iconBubble: { minWidth: 48, height: 48, paddingHorizontal: 12, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  streakDot: { position: 'absolute', right: -6, top: -8, backgroundColor: '#f43f5e', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1 },
  streakDotText: { color: '#fff', fontSize: 10, fontWeight: '900' },
  levelBox: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 9, alignItems: 'center' },
  levelText: { color: '#facc15', fontSize: 10, fontWeight: '900', textTransform: 'uppercase', marginTop: 4 },
  twoCol: { flexDirection: 'row', gap: 12 },
  actionTile: { flex: 1, minHeight: 126, borderWidth: 1, borderRadius: 22, padding: 18, alignItems: 'center', justifyContent: 'center', gap: 12 },
  amountPositive: { fontSize: 15, fontWeight: '900' },
  mapCard: { height: 250, borderRadius: 28, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  mapGrid: { ...StyleSheet.absoluteFillObject, opacity: 0.85 },
  routePin: { position: 'absolute', width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: '#fff' },
  routeLine: { position: 'absolute', width: 220, height: 5, borderRadius: 5, top: 116, left: 66, transform: [{ rotate: '28deg' }] },
  mapOverlay: { alignItems: 'center', gap: 8, backgroundColor: '#020617cc', borderColor: '#ffffff22', borderWidth: 1, borderRadius: 22, padding: 18 },
  mapTitle: { color: '#fff', fontSize: 22, fontWeight: '900' },
  mapSub: { color: '#94a3b8', fontSize: 14, fontWeight: '800' },
  vehicleGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  vehicleChip: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 8 },
  vehicleText: { fontSize: 13, fontWeight: '900' },
  statBox: { flex: 1, borderWidth: 1, borderRadius: 16, padding: 14 },
  metricPanel: { borderWidth: 1, borderRadius: 18, padding: 15, flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 6 },
  routeWrap: { gap: 18, paddingLeft: 4, marginTop: 2 },
  routeStem: { position: 'absolute', left: 10, top: 14, bottom: 14, width: 2, borderRadius: 2 },
  routePoint: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  routeDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, marginTop: 4, zIndex: 1 },
  routeLabel: { fontSize: 10, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 4 },
  heroSmall: { borderRadius: 26, padding: 22, overflow: 'hidden', gap: 12 },
  heroCornerIcon: { position: 'absolute', right: 18, top: 18, opacity: 0.26 },
  whiteIcon: { backgroundColor: '#ffffff22', borderColor: '#ffffff33', borderWidth: 1, borderRadius: 14, padding: 10 },
  bannerTitle: { color: '#fff', fontSize: 25, fontWeight: '900' },
  bannerText: { color: '#d1fae5', fontSize: 14, lineHeight: 21, maxWidth: '90%' },
  overlay: { flex: 1, backgroundColor: '#020617f4', alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 },
  countdownPill: { position: 'absolute', right: 24, top: 56, backgroundColor: '#0f172a', borderColor: '#1e293b', borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', gap: 8, alignItems: 'center' },
  countdownText: { fontSize: 14, fontWeight: '900' },
  overlayTitle: { color: '#fff', fontSize: 23, fontWeight: '900', textAlign: 'center' },
  overlayText: { color: '#94a3b8', textAlign: 'center', fontWeight: '700' },
  miniButton: { borderRadius: 12, paddingHorizontal: 14, paddingVertical: 9 },
  miniButtonText: { fontSize: 11, fontWeight: '900' },
  walletAmount: { fontSize: 42, fontWeight: '900', marginVertical: 6 },
  notice: { borderWidth: 1, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600' },
  ledgerRow: { padding: 16, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  txAmount: { fontSize: 14, fontWeight: '900' },
  modalBackdrop: { flex: 1, backgroundColor: '#020617cc', justifyContent: 'center', padding: 18 },
  modalCard: { borderWidth: 1, borderRadius: 26, padding: 18, gap: 13, maxWidth: 520, width: '100%', alignSelf: 'center' },
  smallIconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  segment: { borderWidth: 1, borderRadius: 17, padding: 5, flexDirection: 'row', gap: 6 },
  segmentButton: { flex: 1, borderWidth: 1, borderColor: 'transparent', borderRadius: 13, paddingVertical: 10, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  segmentText: { fontSize: 13, fontWeight: '900', textTransform: 'uppercase' },
  avatar: { width: 68, height: 68, borderRadius: 34, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  profileName: { fontSize: 20, fontWeight: '900', marginBottom: 4 },
  infoLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  menuButton: { borderWidth: 1, borderRadius: 18, padding: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menuIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  switchTrack: { width: 52, height: 28, borderRadius: 14, padding: 3 },
  switchKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' },
  switchKnobOn: { transform: [{ translateX: 24 }] },
  divider: { height: 1, marginVertical: 2 },
  swatches: { flexDirection: 'row', gap: 15, marginTop: 4 },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 3 },
  swatchActive: { transform: [{ scale: 1.12 }] },
  logoutButton: { backgroundColor: '#ef444419', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: '#ef4444', fontSize: 15, fontWeight: '900' },
  guideTitle: { fontSize: 30, fontWeight: '900', textAlign: 'center' },
  guideSub: { textAlign: 'center', fontWeight: '700', marginTop: -12 },
  guideIcon: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  guideCheck: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  banner: { borderWidth: 1, borderRadius: 24, padding: 20, gap: 12 },
  bannerDarkTitle: { fontSize: 24, fontWeight: '900' },
  empty: { borderWidth: 1, borderRadius: 24, padding: 34, alignItems: 'center', gap: 12 },
  emptyIcon: { width: 88, height: 88, borderRadius: 44, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  inputWrap: { minHeight: 50, borderWidth: 1, borderRadius: 15, paddingHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, fontSize: 15, fontWeight: '700', paddingVertical: Platform.OS === 'ios' ? 14 : 10 },
  primaryButton: { minHeight: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14, flex: 1 },
  primaryButtonText: { color: '#020617', fontSize: 14, fontWeight: '900' },
  secondaryButton: { minHeight: 50, borderWidth: 1, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, flex: 1 },
  secondaryButtonText: { fontSize: 14, fontWeight: '900' },
  loginWrap: { flex: 1, padding: 18, justifyContent: 'center', gap: 18 },
  loginHero: { borderRadius: 30, padding: 26, minHeight: 220, justifyContent: 'flex-end', overflow: 'hidden' },
  logoBadge: { width: 62, height: 62, borderRadius: 20, backgroundColor: '#ffffffcc', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  loginTitle: { color: '#fff', fontSize: 40, fontWeight: '900' },
  loginText: { color: '#d1fae5', fontSize: 15, lineHeight: 22, fontWeight: '700', marginTop: 8 },
  navWrap: { position: 'absolute', left: 0, right: 0, bottom: 18, paddingHorizontal: 22, alignItems: 'center' },
  nav: { width: '100%', maxWidth: 430, borderWidth: 1, borderRadius: 34, paddingHorizontal: 8, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between' },
  navItem: { width: 62, minHeight: 58, alignItems: 'center', justifyContent: 'center' },
  navIcon: { width: 45, height: 45, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  navLabel: { fontSize: 9, fontWeight: '900', textTransform: 'uppercase', marginTop: -2 }
});
