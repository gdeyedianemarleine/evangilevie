// ====================================================================
// ÉVANGILE CONNECT — RÉDACTION D'UN MESSAGE DU DÉPARTEMENT D'ÉVANGÉLISATION
// Message direct, exhortation, verset biblique ou enseignement, adressé
// à une personne rencontrée (personId) ou diffusé à toutes (null).
// Validation Zod + soumission protégée contre les doubles envois.
// ====================================================================

import React from 'react';
import { Text, View } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { QueryKey } from '@tanstack/react-query';
import { Send } from '../icons';
import { useAppMutation } from '../../hooks/queries';
import { churchMessageSchema, ChurchMessageFormData, PERSON_MESSAGE_KINDS } from '../../lib/schemas';
import { PERSON_MESSAGE_KIND_LABELS, sendChurchMessage } from '../../lib/spaceData';
import { colors, spacing } from '../../lib/theme';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { ChipGroup } from '../ui/Controls';
import { sheetFieldLabel } from '../ui/FormSheet';

const DEFAULTS: ChurchMessageFormData = { kind: 'message', title: '', body: '', verseReference: '' };

export const ChurchMessageComposer: React.FC<{
  churchId: string;
  personId: string | null;
  invalidate: QueryKey[];
  submitLabel?: string;
  onSent?: () => void;
}> = ({ churchId, personId, invalidate, submitLabel = 'Envoyer', onSent }) => {
  const { control, handleSubmit, reset, watch, formState: { errors } } = useForm<ChurchMessageFormData>({
    resolver: zodResolver(churchMessageSchema),
    defaultValues: DEFAULTS,
  });
  const kind = watch('kind');

  const send = useAppMutation({
    mutationFn: (data: ChurchMessageFormData) =>
      sendChurchMessage({
        churchId,
        personId,
        kind: data.kind,
        title: data.title,
        body: data.body,
        verseReference: data.verseReference,
      }),
    successMessage: personId ? 'Message envoyé' : 'Message diffusé',
    successDetail: personId ? undefined : 'Toutes les personnes rencontrées joignables le recevront dans leur espace.',
    invalidate,
    onSuccess: () => {
      reset(DEFAULTS);
      onSent?.();
    },
  });

  return (
    <View style={{ gap: spacing.sm }}>
      <Controller
        control={control}
        name="kind"
        render={({ field: { onChange, value } }) => (
          <>
            <Text style={sheetFieldLabel.label}>Type</Text>
            <ChipGroup
              options={PERSON_MESSAGE_KINDS.map((k) => ({ value: k, label: PERSON_MESSAGE_KIND_LABELS[k] }))}
              value={value}
              onChange={onChange}
              scrollable
              accessibilityLabel="Type de message"
            />
          </>
        )}
      />
      {kind !== 'message' ? (
        <Controller
          control={control}
          name="title"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input label="Titre (facultatif)" value={value ?? ''} onBlur={onBlur} onChangeText={onChange} error={errors.title?.message} maxLength={200} />
          )}
        />
      ) : null}
      {kind === 'verse' ? (
        <Controller
          control={control}
          name="verseReference"
          render={({ field: { onChange, onBlur, value } }) => (
            <Input
              label="Référence"
              placeholder="Ex. Jean 3:16"
              value={value ?? ''}
              onBlur={onBlur}
              onChangeText={onChange}
              error={errors.verseReference?.message}
              maxLength={100}
            />
          )}
        />
      ) : null}
      <Controller
        control={control}
        name="body"
        render={({ field: { onChange, onBlur, value } }) => (
          <Input
            label={kind === 'verse' ? 'Texte du verset et mot d’accompagnement' : 'Message'}
            multiline
            value={value}
            onBlur={onBlur}
            onChangeText={onChange}
            error={errors.body?.message}
            maxLength={4000}
          />
        )}
      />
      <Button
        title={submitLabel}
        icon={<Send size={16} color={colors.textWhite} />}
        onPress={handleSubmit((data) => send.submit(data))}
        loading={send.isPending}
        disabled={send.isPending}
        fullWidth
      />
    </View>
  );
};
