import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  KeyboardAvoidingView, Platform, TouchableOpacity,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useAuth } from '../../context/AuthContext';
import { registerUser } from '../../services/auth.service';
import { updateUser, isUserCPFTaken, isUserEmailTaken } from '../../services/users.service';
import { logAction, createLogEntry } from '../../services/logs.service';
import { UserProfile } from '../../types';
import { Input } from '../../components/common/Input';
import { Button } from '../../components/common/Button';
import { PhotoPicker } from '../../components/common/PhotoPicker';
import { Colors } from '../../constants/colors';
import { Typography, Spacing, BorderRadius } from '../../constants/typography';
import {
  User, Mail, Smartphone, Key, FileText, Calendar, Shield,
  CheckCircle2, XCircle,
} from 'lucide-react-native';
import { UserStatusLabels } from '../../constants/roles';
import {
  isValidCPF, isValidEmail, isValidPhone,
  formatCPF, formatPhone, formatDateInput, dateInputToISO, formatDateBR,
} from '../../utils/validators';

export const CreateEditSyndicScreen: React.FC<{ navigation: any; route: any }> = ({
  navigation, route,
}) => {
  const { user: currentUser } = useAuth();
  const existing: UserProfile | undefined = route.params?.user;

  // ─── Form State ──────────────────────────────────────────────────────
  const [name, setName] = useState(existing?.name ?? '');
  const [cpf, setCpf] = useState(existing?.cpf ? formatCPF(existing.cpf) : '');
  const [rg, setRg] = useState(existing?.rg ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [phone, setPhone] = useState(existing?.phone ? formatPhone(existing.phone) : '');
  const [birthDate, setBirthDate] = useState(
    existing?.birthDate ? formatDateBR(existing.birthDate) : '',
  );
  const [photoURL, setPhotoURL] = useState<string>(existing?.photoURL ?? '');
  const [status, setStatus] = useState<'active' | 'inactive'>(existing?.status ?? 'active');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // ─── Masked Inputs ───────────────────────────────────────────────────
  const handleCPFChange = (value: string) => {
    setCpf(formatCPF(value));
    if (errors.cpf) setErrors((prev) => ({ ...prev, cpf: '' }));
  };

  const handlePhoneChange = (value: string) => {
    setPhone(formatPhone(value));
    if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
  };

  const handleBirthDateChange = (value: string) => {
    setBirthDate(formatDateInput(value));
    if (errors.birthDate) setErrors((prev) => ({ ...prev, birthDate: '' }));
  };

  const clearError = (field: string) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  // ─── Validation ──────────────────────────────────────────────────────
  const validate = useCallback(async (): Promise<boolean> => {
    const e: Record<string, string> = {};

    if (!name.trim()) e.name = 'Nome é obrigatório';

    const rawCpf = cpf.replace(/\D/g, '');
    if (!rawCpf) e.cpf = 'CPF é obrigatório';
    else if (!isValidCPF(rawCpf)) e.cpf = 'CPF inválido';

    if (!rg.trim()) e.rg = 'RG é obrigatório';

    if (!email.trim()) e.email = 'E-mail é obrigatório';
    else if (!isValidEmail(email)) e.email = 'E-mail inválido';

    const rawPhone = phone.replace(/\D/g, '');
    if (!rawPhone) e.phone = 'Telefone é obrigatório';
    else if (!isValidPhone(rawPhone)) e.phone = 'Telefone inválido';

    if (!birthDate.trim()) e.birthDate = 'Data de nascimento é obrigatória';
    else {
      const iso = dateInputToISO(birthDate);
      if (!iso) e.birthDate = 'Data inválida (DD/MM/AAAA)';
    }

    if (!existing && !password) e.password = 'Senha é obrigatória';
    else if (!existing && password.length < 6) e.password = 'Mínimo 6 caracteres';

    // Async duplicate checks
    if (!e.cpf) {
      const taken = await isUserCPFTaken(rawCpf, existing?.uid);
      if (taken) e.cpf = 'Este CPF já está cadastrado';
    }
    if (!e.email && !existing) {
      const taken = await isUserEmailTaken(email.trim());
      if (taken) e.email = 'Este e-mail já está cadastrado';
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  }, [name, cpf, rg, email, phone, birthDate, password, existing]);

  // ─── Save ────────────────────────────────────────────────────────────
  const handleSave = async () => {
    const isValid = await validate();
    if (!isValid) {
      Toast.show({ type: 'error', text1: 'Atenção', text2: 'Corrija os erros no formulário.' });
      return;
    }

    setLoading(true);
    try {
      const rawCpf = cpf.replace(/\D/g, '');
      const rawPhone = phone.replace(/\D/g, '');
      const isoDate = dateInputToISO(birthDate);

      if (existing) {
        await updateUser(existing.uid, {
          name: name.trim(),
          cpf: rawCpf,
          rg: rg.trim(),
          phone: rawPhone,
          birthDate: isoDate,
          photoURL,
          status,
        });
        await logAction(createLogEntry(
          currentUser!.uid, currentUser!.name, 'update', 'user', existing.uid, name.trim(), 'Dados do síndico atualizados'
        ));
        navigation.navigate('SyndicsList');
        Toast.show({ type: 'success', text1: 'Atualizado', text2: 'Síndico atualizado com sucesso.' });
      } else {
        const createdUser = await registerUser(email.trim(), password, name.trim(), 'syndic', {
          phone: rawPhone,
          cpf: rawCpf,
          rg: rg.trim(),
          birthDate: isoDate,
          photoURL,
        });
        await logAction(createLogEntry(
          currentUser!.uid, currentUser!.name, 'create', 'user', createdUser.uid, name.trim(), 'Novo síndico cadastrado'
        ));
        navigation.navigate('SyndicsList');
        Toast.show({ type: 'success', text1: 'Cadastrado', text2: 'Síndico cadastrado com sucesso.' });
      }
    } catch (err: any) {
      let msg = 'Erro ao salvar. Verifique os dados.';
      if (err.code === 'auth/email-already-in-use') msg = 'Este e-mail já está sendo usado.';
      else if (err.code === 'auth/invalid-email') msg = 'Formato de e-mail inválido.';
      else if (err.code === 'auth/weak-password') msg = 'Senha fraca (mínimo 6 caracteres).';
      Toast.show({ type: 'error', text1: 'Falha no cadastro', text2: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">

        {/* Header */}
        <View style={styles.headerContainer}>
          <View style={styles.headerIconBg}>
            <Shield size={32} color={Colors.accent} />
          </View>
          <Text style={styles.title}>{existing ? 'Editar Síndico' : 'Novo Síndico'}</Text>
          <Text style={styles.subtitle}>
            {existing
              ? 'Atualize os dados do síndico abaixo.'
              : 'Preencha os dados para cadastrar um novo síndico no condomínio.'}
          </Text>
        </View>

        <View style={styles.form}>

          {/* Photo */}
          <PhotoPicker
            value={photoURL || undefined}
            onChange={setPhotoURL}
            label="Foto do síndico"
          />

          {/* Name */}
          <Input
            label="Nome completo *"
            value={name}
            onChangeText={(v) => { setName(v); clearError('name'); }}
            placeholder="Nome completo"
            error={errors.name}
            leftIcon={<User size={20} color={Colors.textSecondary} />}
          />

          {/* CPF */}
          <Input
            label="CPF *"
            value={cpf}
            onChangeText={handleCPFChange}
            keyboardType="numeric"
            placeholder="000.000.000-00"
            error={errors.cpf}
            leftIcon={<FileText size={20} color={Colors.textSecondary} />}
          />

          {/* RG */}
          <Input
            label="RG *"
            value={rg}
            onChangeText={(v) => { setRg(v); clearError('rg'); }}
            placeholder="00.000.000-0"
            error={errors.rg}
            leftIcon={<FileText size={20} color={Colors.textSecondary} />}
          />

          {/* Email */}
          <Input
            label="E-mail *"
            value={email}
            onChangeText={(v) => { setEmail(v); clearError('email'); }}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="email@exemplo.com"
            error={errors.email}
            leftIcon={<Mail size={20} color={Colors.textSecondary} />}
            editable={!existing}
          />

          {/* Phone */}
          <Input
            label="Telefone *"
            value={phone}
            onChangeText={handlePhoneChange}
            keyboardType="phone-pad"
            placeholder="(18) 99999-9999"
            error={errors.phone}
            leftIcon={<Smartphone size={20} color={Colors.textSecondary} />}
          />

          {/* Birth Date */}
          <Input
            label="Data de nascimento *"
            value={birthDate}
            onChangeText={handleBirthDateChange}
            keyboardType="numeric"
            placeholder="DD/MM/AAAA"
            error={errors.birthDate}
            leftIcon={<Calendar size={20} color={Colors.textSecondary} />}
          />

          {/* Status (only when editing) */}
          {existing && (
            <>
              <Text style={styles.fieldLabel}>Status</Text>
              <View style={styles.selectorRow}>
                {(['active', 'inactive'] as const).map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[
                      styles.selectorCard,
                      status === s && styles.selectorCardActive,
                      s === 'inactive' && status === s && styles.selectorCardInactive,
                    ]}
                    onPress={() => setStatus(s)}
                    activeOpacity={0.8}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {s === 'active'
                        ? <CheckCircle2 size={16} color={status === s ? Colors.accent : Colors.textSecondary} />
                        : <XCircle size={16} color={status === s ? Colors.error : Colors.textSecondary} />
                      }
                      <Text
                        style={[
                          styles.selectorLabel,
                          status === s && styles.selectorLabelActive,
                          s === 'inactive' && status === s && { color: Colors.error },
                        ]}
                      >
                        {UserStatusLabels[s]}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {/* Password (only when creating) */}
          {!existing && (
            <Input
              label="Senha inicial *"
              value={password}
              onChangeText={(v) => { setPassword(v); clearError('password'); }}
              secureTextEntry
              placeholder="Mínimo 6 caracteres"
              error={errors.password}
              leftIcon={<Key size={20} color={Colors.textSecondary} />}
              hint="O síndico poderá alterar sua senha depois."
            />
          )}

          {/* Submit */}
          <Button
            title={existing ? 'Salvar alterações' : 'Cadastrar Síndico'}
            onPress={handleSave}
            loading={loading}
            fullWidth
            size="lg"
            style={styles.saveBtn}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Colors.background },
  container: { padding: Spacing.xl, paddingBottom: 60 },
  headerContainer: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  headerIconBg: {
    width: 72,
    height: 72,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent + '18',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: Typography['2xl'],
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: Spacing.md,
  },
  form: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  fieldLabel: {
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
    marginTop: Spacing.xs,
  },
  selectorRow: { flexDirection: 'row', gap: Spacing.md },
  selectorCard: {
    flex: 1,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
  },
  selectorCardActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accent + '18',
  },
  selectorCardInactive: {
    borderColor: Colors.error,
    backgroundColor: Colors.error + '18',
  },
  selectorLabel: {
    fontSize: Typography.sm,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
  },
  selectorLabelActive: {
    color: Colors.accent,
    fontWeight: Typography.semiBold,
  },
  saveBtn: { marginTop: Spacing.md },
});
