'use client';

import React from 'react';
import { DatePicker, DatePickerProps } from '@mui/x-date-pickers/DatePicker';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Dayjs } from 'dayjs';

export interface BoutiqueDatePickerProps
  extends Omit<DatePickerProps, 'value' | 'onChange' | 'slotProps'> {
  value: Dayjs | null;
  onChange: (value: Dayjs | null) => void;
  placeholder?: string;
  inputSx?: Record<string, unknown>;
  textFieldSx?: Record<string, unknown>;
  size?: 'small' | 'medium';
  fullWidth?: boolean;
  clearableAction?: boolean;
  slotProps?: DatePickerProps['slotProps'];
}

export function BoutiqueDatePicker({
  value,
  onChange,
  placeholder,
  inputSx,
  textFieldSx,
  size = 'small',
  fullWidth = true,
  clearableAction = false,
  disabled = false,
  slotProps,
  ...rest
}: BoutiqueDatePickerProps) {
  const isMobileTouch = useMediaQuery('(pointer: coarse)');
  const [open, setOpen] = React.useState(false);

  const handleOpen = () => {
    if (!disabled) {
      setOpen(true);
    }
  };

  return (
    <DatePicker
      {...rest}
      disabled={disabled}
      value={value}
      onChange={onChange}
      open={open}
      onOpen={handleOpen}
      onClose={() => setOpen(false)}
      closeOnSelect={true}
      slotProps={{
        ...slotProps,
        field: isMobileTouch
          ? (ownerState) => {
              const externalField =
                typeof slotProps?.field === 'function'
                  ? slotProps.field(ownerState)
                  : slotProps?.field;
              return {
                ...externalField,
                readOnly: true,
              };
            }
          : slotProps?.field,
        actionBar: {
          actions: clearableAction ? ['clear', 'today', 'cancel'] : ['today', 'cancel'],
          ...slotProps?.actionBar,
        },
        popper: {
          ...slotProps?.popper,
          sx: {
            zIndex: 100000,
            ...(typeof slotProps?.popper === 'object' && slotProps.popper && 'sx' in slotProps.popper
              ? (slotProps.popper.sx as Record<string, unknown>)
              : {}),
          },
        },
        dialog: {
          ...slotProps?.dialog,
          sx: {
            zIndex: 100000,
            ...(typeof slotProps?.dialog === 'object' && slotProps.dialog && 'sx' in slotProps.dialog
              ? (slotProps.dialog.sx as Record<string, unknown>)
              : {}),
          },
        },
        textField: {
          ...(typeof slotProps?.textField === 'object' && slotProps.textField ? slotProps.textField : {}),
          size,
          variant: 'standard' as const,
          fullWidth,
          onClick: (e: React.MouseEvent<HTMLElement>) => {
            if (isMobileTouch && !disabled) {
              const target = e.target as HTMLElement | null;
              if (target?.closest?.('.clearButton')) return;
              handleOpen();
            }
          },
          slotProps: {
            input: { disableUnderline: true },
            htmlInput: placeholder ? { placeholder } : undefined,
          },
          sx: {
            width: fullWidth ? '100%' : undefined,
            cursor: isMobileTouch ? 'pointer' : undefined,
            '& .MuiPickersInputBase-root, & .MuiInputBase-root': {
              cursor: isMobileTouch ? 'pointer' : undefined,
            },
            '& .MuiPickersSectionList-root, & .MuiInputBase-input': {
              cursor: isMobileTouch ? 'pointer' : undefined,
              ...inputSx,
            },
            ...textFieldSx,
          },
        },
      }}
    />
  );
}
