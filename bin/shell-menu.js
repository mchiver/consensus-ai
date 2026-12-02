'use strict';

// shell-menu - "Open in Consensus" in the Windows file explorer's context menu, on a folder and on the empty space
// inside a folder, each opening that folder in the Sidecar of this checkout: Electron run over sidecar/ with the
// folder as its one argument, the same start as npm run sidecar -- <folder>. A folder already open in a Sidecar is
// brought to the front, as that start does.
//
//   npm run shell-menu                 add the two menu entries
//   npm run shell-menu -- remove       take them away
//   npm run shell-menu -- show         print the registry values, write nothing
//
// The entries are written for the current user alone (HKCU\Software\Classes), so no administrator is needed. They
// name this checkout by its absolute path: run it again when the checkout moves. An installed Consensus Sidecar is
// not looked for; this is the menu for running from the checkout.

const FS = require( 'fs' );
const PATH = require( 'path' );
const CHILD_PROCESS = require( 'child_process' );

const ROOT = PATH.join( __dirname, '..' );
const ELECTRON_EXE = PATH.join( ROOT, 'node_modules', 'electron', 'dist', 'electron.exe' );
const SIDECAR_APP = PATH.join( ROOT, 'sidecar' );
const ICON = PATH.join( ROOT, 'desktop', 'icon.ico' );

const LABEL = 'Open in Consensus';
const KEY_NAME = 'ConsensusSidecar';
const CLASSES = 'HKCU\\Software\\Classes';
const USAGE = 'usage: node bin/shell-menu.js [install|remove|show]';

// One entry per place the menu appears. Argument is what the explorer puts in for the folder: %1 is the folder
// clicked, %V the folder whose empty space was clicked.
const ENTRIES =
[
	{ Key: CLASSES + '\\Directory\\shell\\' + KEY_NAME, Argument: '%1' },
	{ Key: CLASSES + '\\Directory\\Background\\shell\\' + KEY_NAME, Argument: '%V' },
];


//---------------------------------------------------------------------
// The command line the explorer runs for an entry.

function command_line( Argument )
{
	return '"' + ELECTRON_EXE + '" "' + SIDECAR_APP + '" "' + Argument + '"';
}


//---------------------------------------------------------------------
// reg.exe run with the arguments given; the arguments are passed as they are, with no shell between.

function run_reg( Arguments )
{
	let result = CHILD_PROCESS.spawnSync( 'reg.exe', Arguments, { encoding: 'utf8' } );
	if ( result.error )
	{
		throw result.error;
	}
	return result;
}


//---------------------------------------------------------------------

function install()
{
	if ( !FS.existsSync( ELECTRON_EXE ) )
	{
		throw new Error( 'Electron is not installed in this checkout (' + ELECTRON_EXE + '). Run npm install first.' );
	}
	for ( let entry of ENTRIES )
	{
		let values =
		[
			[ entry.Key, '/ve', LABEL ],
			[ entry.Key, '/v', 'Icon', ICON ],
			[ entry.Key + '\\command', '/ve', command_line( entry.Argument ) ],
		];
		for ( let value of values )
		{
			let key = value[ 0 ];
			let data = value[ value.length - 1 ];
			let name = value.slice( 1, value.length - 1 );
			let result = run_reg( [ 'add', key ].concat( name, [ '/t', 'REG_SZ', '/d', data, '/f' ] ) );
			if ( result.status !== 0 )
			{
				throw new Error( 'reg add ' + key + ' failed: ' + result.stderr.trim() );
			}
		}
		console.log( 'added    ' + entry.Key );
	}
	console.log( '"' + LABEL + '" is in the folder menu. On Windows 11 it is under "Show more options".' );
}


//---------------------------------------------------------------------

function remove()
{
	for ( let entry of ENTRIES )
	{
		let found = run_reg( [ 'query', entry.Key ] );
		if ( found.status !== 0 )
		{
			console.log( 'absent   ' + entry.Key );
			continue;
		}
		let result = run_reg( [ 'delete', entry.Key, '/f' ] );
		if ( result.status !== 0 )
		{
			throw new Error( 'reg delete ' + entry.Key + ' failed: ' + result.stderr.trim() );
		}
		console.log( 'removed  ' + entry.Key );
	}
}


//---------------------------------------------------------------------

function show()
{
	for ( let entry of ENTRIES )
	{
		console.log( entry.Key );
		console.log( '\t(Default) = ' + LABEL );
		console.log( '\tIcon      = ' + ICON );
		console.log( '\tcommand   = ' + command_line( entry.Argument ) );
	}
}


//---------------------------------------------------------------------

function main()
{
	if ( process.platform !== 'win32' )
	{
		console.error( 'shell-menu: the file explorer menu is for Windows alone.' );
		process.exit( 1 );
	}
	let action = process.argv[ 2 ] || 'install';
	try
	{
		if ( action === 'install' ) { install(); }
		else if ( action === 'remove' ) { remove(); }
		else if ( action === 'show' ) { show(); }
		else
		{
			console.error( USAGE );
			process.exit( 1 );
		}
	}
	catch ( error )
	{
		console.error( 'shell-menu: ' + error.message );
		process.exit( 1 );
	}
}

main();
