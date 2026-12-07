import { useCallback, useEffect, useState } from 'react';

export interface AudioInputDeviceOption {
  deviceId: string;
  label: string;
}

export interface UseAudioInputDevicesResult {
  devices: AudioInputDeviceOption[];
  hasUnlabeledDevices: boolean;
  isLoading: boolean;
  refreshDevices: () => Promise<AudioInputDeviceOption[]>;
}

function normalizeAudioInputs(rawDevices: MediaDeviceInfo[]): {
  options: AudioInputDeviceOption[];
  hasUnlabeled: boolean;
} {
  const audioInputs = rawDevices.filter((d) => d.kind === 'audioinput');
  const withIds = audioInputs.filter((d) => d.deviceId.length > 0);
  const hasUnlabeled =
    audioInputs.length > 0 &&
    (withIds.length === 0 || withIds.every((d) => !d.label));

  const seen = new Set<string>();
  const options: AudioInputDeviceOption[] = [];

  for (const device of withIds) {
    if (seen.has(device.deviceId)) continue;
    seen.add(device.deviceId);
    options.push({
      deviceId: device.deviceId,
      label:
        device.label ||
        (device.deviceId === 'default'
          ? 'System Default Microphone'
          : `Microphone ${options.length + 1}`),
    });
  }

  return { options, hasUnlabeled };
}

export function useAudioInputDevices(): UseAudioInputDevicesResult {
  const [devices, setDevices] = useState<AudioInputDeviceOption[]>([]);
  const [hasUnlabeledDevices, setHasUnlabeledDevices] =
    useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const applyRawDevices = useCallback(
    (raw: MediaDeviceInfo[]): AudioInputDeviceOption[] => {
      const { options, hasUnlabeled } = normalizeAudioInputs(raw);
      setDevices(options);
      setHasUnlabeledDevices(hasUnlabeled);
      return options;
    },
    [],
  );

  const refreshDevices = useCallback(async (): Promise<
    AudioInputDeviceOption[]
  > => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setDevices([]);
      setHasUnlabeledDevices(false);
      return [];
    }

    setIsLoading(true);
    try {
      const raw = await navigator.mediaDevices.enumerateDevices();
      return applyRawDevices(raw);
    } catch {
      return [];
    } finally {
      setIsLoading(false);
    }
  }, [applyRawDevices]);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.enumerateDevices) return;

    let cancelled = false;

    const loadDevices = () => {
      void mediaDevices
        .enumerateDevices()
        .then((raw) => {
          if (cancelled) return;
          applyRawDevices(raw);
        })
        .catch(() => undefined);
    };

    loadDevices();

    if (!mediaDevices.addEventListener) {
      return () => {
        cancelled = true;
      };
    }

    mediaDevices.addEventListener('devicechange', loadDevices);
    return () => {
      cancelled = true;
      mediaDevices.removeEventListener('devicechange', loadDevices);
    };
  }, [applyRawDevices]);

  return {
    devices,
    hasUnlabeledDevices,
    isLoading,
    refreshDevices,
  };
}
