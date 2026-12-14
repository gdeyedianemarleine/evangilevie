import React, { useEffect, useRef, useState } from 'react';
import { Text, Platform, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { review } from '../../lib/review';
import { confirmAction } from '../../lib/confirm';
import { Button } from '../ui/Button';
import { s } from '../ui/Explore';
import { useToast } from '../ui/Toast';
import { toUserMessage } from '../../lib/errors';

export function Report({ id, kind, refresh }: { id: number; kind: string; refresh: () => void }) {
  const toast = useToast();
  const check = useMutation({
    mutationFn: () => review({ kind, report: id }),
    onSuccess: (r) => {
      toast.info(r.removed ? 'Publication retirée' : 'Réexamen terminé. Contenu maintenu.');
      refresh();
    },
    onError: (e) => toast.error('Contrôle impossible', toUserMessage(e)),
  });
  return (
    <Button
      size="sm"
      title="Signaler"
      variant="ghost"
      loading={check.isPending}
      onPress={async () => {
        if (
          await confirmAction({
            title: 'Demander un réexamen ?',
            message: 'Le texte déjà publié sera de nouveau évalué par le service de modération OpenAI.',
            confirmLabel: 'Signaler',
          })
        )
          check.mutate();
      }}
    />
  );
}
export function AudioClip({ value }: { value: string }) {
  if (Platform.OS !== 'web') return <Text style={s.body}>Lecture dans l’APK ou sur le Web.</Text>;
  return <audio controls style={{ width: '100%' }} src={'data:audio/webm;base64,' + value} />;
}
export function Voice({
  value,
  change,
  disabled,
}: {
  value: string;
  change: (v: string) => void;
  disabled: boolean;
}) {
  const active = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false),
    [recording, setRecording] = useState(false),
    [error, setError] = useState(''),
    [stats, setStats] = useState('');
  const stop = () => {
    if (active.current?.state === 'recording') active.current.stop();
    active.current?.stream.getTracks().forEach((x) => x.stop());
    clearTimeout(timer.current);
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stop();
    };
  }, []);
  const start = async () => {
    setError('');
    change('');
    setBusy(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (!mounted.current) {
        stream.getTracks().forEach((x) => x.stop());
        return;
      }
      const recorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 16000,
      });
      active.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      const begin = performance.now();
      recorder.onstop = () => {
        stream?.getTracks().forEach((x) => x.stop());
        clearTimeout(timer.current);
        if (!mounted.current) return;
        setRecording(false);
        const duration = (performance.now() - begin) / 1000;
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const percent = Math.floor(100 * (1 - blob.size / (32000 * duration)));
        if (duration < 3 || blob.size === 0 || percent < 90 || blob.size > 300000) {
          setError('Enregistrez au moins 3 secondes. Le fichier doit être réduit de 90 % minimum.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (mounted.current) {
            change(String(reader.result).split(',')[1]);
            setStats(
              Math.round(duration) +
                ' s · ' +
                Math.ceil(blob.size / 1024) +
                ' Ko · −' +
                percent +
                ' % par rapport au PCM mono 16 kHz / 16 bits',
            );
          }
        };
        reader.readAsDataURL(blob);
      };
      recorder.start();
      setRecording(true);
      timer.current = setTimeout(stop, 90000);
    } catch {
      stream?.getTracks().forEach((x) => x.stop());
      setError('Microphone indisponible. Vérifiez son autorisation.');
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported('audio/webm;codecs=opus'))
    return <Text style={s.error}>Un navigateur compatible WebM Opus ou l’APK Android est nécessaire.</Text>;
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.body}>
        Parlez en français, entre 3 et 90 secondes. Enregistrez uniquement votre propre voix.
      </Text>
      <Button
        variant={recording ? 'destructive' : 'outline'}
        title={recording ? 'Arrêter le micro' : value ? 'Réenregistrer' : 'Enregistrer ma prière'}
        onPress={recording ? stop : start}
        loading={busy}
        disabled={disabled}
      />
      {!!value && (
        <>
          <AudioClip value={value} />
          <Text style={s.label}>{stats}</Text>
        </>
      )}
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}
