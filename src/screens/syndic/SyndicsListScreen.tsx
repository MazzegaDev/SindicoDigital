import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, RefreshControl, Alert,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { Plus, Shield, Mail, Phone, Pencil, Trash2, UserCheck, UserX } from 'lucide-react-native';
import { UserProfile } from '../../types';
import { subscribeToUsersByRole, deleteUserEntry, updateUser } from '../../services/users.service';
import { logAction, createLogEntry } from '../../services/logs.service';
import { useAuth } from '../../context/AuthContext';
import { SearchBar } from '../../components/common/SearchBar';
import { EmptyState } from '../../components/common/EmptyState';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { SkeletonLoader } from '../../components/common/SkeletonLoader';
import { Badge } from '../../components/common/Badge';
import { Colors } from '../../constants/colors';
import { Typography, Spacing, BorderRadius } from '../../constants/typography';
import { formatPhone } from '../../utils/validators';

export const SyndicsListScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const [syndics, setSyndics] = useState<UserProfile[]>([]);
  const [filtered, setFiltered] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const unsub = subscribeToUsersByRole('syndic', (list) => {
      // Exclude the current logged-in syndic from the list
      const others = list.filter((s) => s.uid !== user?.uid);
      setSyndics(others);
      setFiltered(filterList(others, search));
      setLoading(false);
      setRefreshing(false);
    });
    return unsub;
  }, [user?.uid]);

  const filterList = (list: UserProfile[], query: string) => {
    if (!query.trim()) return list;
    const q = query.toLowerCase();
    return list.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        (s.phone && formatPhone(s.phone).includes(q)),
    );
  };

  const handleSearch = useCallback(
    (text: string) => {
      setSearch(text);
      setFiltered(filterList(syndics, text));
    },
    [syndics],
  );

  const onRefresh = () => setRefreshing(true);

  const handleToggleStatus = async (syndic: UserProfile) => {
    const newStatus = syndic.status === 'active' ? 'inactive' : 'active';
    const label = newStatus === 'active' ? 'ativado' : 'desativado';
    try {
      await updateUser(syndic.uid, { status: newStatus });
      await logAction(createLogEntry(user!.uid, user!.name, 'update', 'user', syndic.uid, syndic.name, `Status alterado para ${newStatus}`));
      Toast.show({ type: 'success', text1: 'Status atualizado', text2: `Síndico ${label} com sucesso.` });
    } catch {
      Toast.show({ type: 'error', text1: 'Erro', text2: 'Não foi possível alterar o status.' });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteUserEntry(deleteTarget.uid);
      await logAction(createLogEntry(user!.uid, user!.name, 'delete', 'user', deleteTarget.uid, deleteTarget.name));
      Toast.show({ type: 'success', text1: 'Removido', text2: 'Síndico removido com sucesso.' });
    } catch {
      Toast.show({ type: 'error', text1: 'Erro', text2: 'Não foi possível remover o síndico.' });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const renderItem = ({ item }: { item: UserProfile }) => (
    <View style={styles.card}>
      <View style={styles.avatarContainer}>
        <Shield size={28} color={Colors.accent} />
      </View>

      <View style={styles.info}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
          <Badge
            label={item.status === 'active' ? 'Ativo' : 'Inativo'}
            variant={item.status === 'active' ? 'success' : 'error'}
          />
        </View>

        <View style={styles.detailRow}>
          <Mail size={13} color={Colors.textMuted} />
          <Text style={styles.detailText} numberOfLines={1}>{item.email}</Text>
        </View>

        {item.phone ? (
          <View style={styles.detailRow}>
            <Phone size={13} color={Colors.textMuted} />
            <Text style={styles.detailText}>{formatPhone(item.phone)}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.actions}>
        {/* Edit */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => navigation.navigate('CreateEditSyndic', { user: item })}
          activeOpacity={0.7}
        >
          <Pencil size={18} color={Colors.accent} />
        </TouchableOpacity>

        {/* Toggle status */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => handleToggleStatus(item)}
          activeOpacity={0.7}
        >
          {item.status === 'active'
            ? <UserX size={18} color={Colors.warning} />
            : <UserCheck size={18} color={Colors.success} />
          }
        </TouchableOpacity>

        {/* Delete */}
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => setDeleteTarget(item)}
          activeOpacity={0.7}
        >
          <Trash2 size={18} color={Colors.error} />
        </TouchableOpacity>
      </View>
    </View>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        {[1, 2, 3].map((i) => (
          <SkeletonLoader key={i} width="100%" height={90} borderRadius={12} style={{ marginBottom: Spacing.md }} />
        ))}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SearchBar
        value={search}
        onChangeText={handleSearch}
        placeholder="Buscar síndico por nome ou e-mail..."
      />

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.uid}
        renderItem={renderItem}
        contentContainerStyle={filtered.length === 0 ? styles.emptyContainer : styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.accent} />}
        ListEmptyComponent={
          <EmptyState
            iconName="Shield"
            title="Nenhum síndico encontrado"
            description={search ? 'Tente outro termo de busca.' : 'Cadastre um novo síndico usando o botão abaixo.'}
          />
        }
      />

      {/* FAB */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateEditSyndic', { role: 'syndic' })}
        activeOpacity={0.85}
      >
        <Plus size={26} color="#fff" />
      </TouchableOpacity>

      {/* Confirm Delete */}
      <ConfirmModal
        visible={!!deleteTarget}
        title="Remover Síndico"
        message={`Tem certeza que deseja remover "${deleteTarget?.name}"? Esta ação não pode ser desfeita.`}
        confirmLabel="Remover"
        confirmVariant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, padding: Spacing.lg },
  list: { paddingBottom: 100 },
  emptyContainer: { flex: 1, justifyContent: 'center', paddingBottom: 80 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    gap: Spacing.md,
  },
  avatarContainer: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent + '18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, flexWrap: 'wrap' },
  name: {
    fontSize: Typography.base,
    fontWeight: Typography.semiBold,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  detailText: { fontSize: Typography.sm, color: Colors.textSecondary, flexShrink: 1 },
  actions: { flexDirection: 'column', gap: Spacing.xs },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  fab: {
    position: 'absolute',
    bottom: 28,
    right: 24,
    width: 58,
    height: 58,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
});
