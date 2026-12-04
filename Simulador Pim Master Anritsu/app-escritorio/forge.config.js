'use strict';
const path = require('node:path');
const { FusesPlugin } = require('@electron-forge/plugin-fuses');
const { FuseV1Options, FuseVersion } = require('@electron/fuses');

const ICONO = path.join(__dirname, 'build', 'icono');

module.exports = {
  packagerConfig: {
    name: 'Simulador PIM Master MW82119B',
    executableName: 'SimuladorPIMMaster',
    appBundleId: 'com.formacion.simuladorpimmaster',
    appCopyright: 'Herramienta de formación interna',
    icon: ICONO, // build/icono.ico
    asar: true,
    // Manuales Anritsu como recurso externo: resources/manuales/*.pdf
    extraResource: [path.join(__dirname, 'recursos', 'manuales')],
    // Solo se empaqueta lo necesario (src + dependencias de producción)
    ignore: [/^\/(recursos|build|docs|scripts|pruebas|out|entrega)(\/|$)/, /^\/construir\.ps1$/, /\.md$/],
    win32metadata: {
      CompanyName: 'Formación RF',
      FileDescription: 'Simulador PIM Master MW82119B-0900',
      ProductName: 'Simulador PIM Master MW82119B',
      InternalName: 'SimuladorPIMMaster',
      OriginalFilename: 'SimuladorPIMMaster.exe',
    },
  },
  rebuildConfig: {},
  makers: [
    {
      // Instalador Windows (.exe) — Squirrel.Windows: instala en %LOCALAPPDATA% y crea accesos directos
      name: '@electron-forge/maker-squirrel',
      config: {
        name: 'SimuladorPIMMaster',
        title: 'Simulador PIM Master MW82119B',
        authors: 'Formación RF',
        description: 'Simulador de entrenamiento PIM Master MW82119B-0900',
        setupExe: 'SimuladorPIMMaster-Setup-1.2.0.exe',
        setupIcon: `${ICONO}.ico`,
        iconUrl: `file:///${`${ICONO}.ico`.replace(/\\/g, '/')}`,
        noMsi: true,
      },
    },
    {
      // Versión portable: ZIP con la aplicación lista para ejecutar sin instalar
      name: '@electron-forge/maker-zip',
      platforms: ['win32'],
    },
  ],
  plugins: [
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};
