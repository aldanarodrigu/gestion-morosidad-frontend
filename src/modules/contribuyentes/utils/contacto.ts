import type { Contacto } from '../services/contactoService'

/**
 * Enlace para llamar o escribir, o undefined si el dato no es claramente un solo teléfono o correo.
 * Con internos o varios números, quitar el texto armaría un número equivocado.
 */
export function enlaceContacto({ tipoContacto, valor }: Contacto): string | undefined {
  const dato = valor.trim()
  if (tipoContacto === 'TELEFONO') {
    const digitos = dato.replace(/\D/g, '')
    return /^\+?[\d\s().-]+$/.test(dato) && digitos.length >= 7 && digitos.length <= 15
      ? `tel:${dato.startsWith('+') ? '+' : ''}${digitos}`
      : undefined
  }
  // Sin ?, & ni comas: no se pueden agregar destinatarios ni otros parámetros al enlace
  return tipoContacto === 'EMAIL' && /^[^\s@,;:?&%]+@[^\s@,;:?&%]+\.[^\s@,;:?&%]+$/.test(dato)
    ? `mailto:${dato}`
    : undefined
}
