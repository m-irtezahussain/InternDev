import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const require=createRequire(import.meta.url);
const root=path.resolve(import.meta.dirname,'..');
// Transpile local components for SSR without adding a separate test bundler.
require.extensions['.tsx']=(module,filename)=>{
 let source=readFileSync(filename,'utf8').replaceAll(/from "@\/([^\"]+)"/g,(_,name)=>`from ${JSON.stringify(path.join(root,name))}`);
 module._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
};
require.extensions['.ts']=require.extensions['.tsx'];
const { AppRouterContext } = require('next/dist/shared/lib/app-router-context.shared-runtime.js');
const router = { replace() {}, refresh() {} };
const renderAuth = mode => renderToStaticMarkup(React.createElement(AppRouterContext.Provider, {value:router}, React.createElement(AuthForm,{mode})));
const Home=require('../app/page.tsx').default;
const {AuthForm}=require('../components/auth/auth-form.tsx');
test('landing links to both auth flows and exposes all feature sections',()=>{const html=renderToStaticMarkup(React.createElement(Home));for(const text of ['href="/signup"','href="/login"','id="resources"','id="vault"','id="credentials"','id="todos"','Sample workspace'])assert.ok(html.includes(text),text);});
test('signup has required labeled identity fields and password guidance',()=>{const html=renderAuth('signup');for(const text of ['for="name"','for="email"','for="password"','minLength="8"','autoComplete="new-password"','Show password','href="/login"'])assert.ok(html.includes(text),text);});
test('login supports password managers and links to signup',()=>{const html=renderAuth('login');assert.ok(html.includes('autoComplete="current-password"'));assert.ok(html.includes('href="/signup"'));assert.ok(!html.includes('id="name"'));});

const {ProjectsScreen}=require('../components/projects/projects-screen.tsx');
const {WorkspaceShell}=require('../components/projects/workspace-shell.tsx');
test('workspace exposes sidebar, project action and accessible loading state',()=>{const html=renderToStaticMarkup(React.createElement(AppRouterContext.Provider,{value:router},React.createElement(WorkspaceShell,null,React.createElement(ProjectsScreen))));for(const text of ['aria-current="page"','Create project','Loading projects','Log out'])assert.ok(html.includes(text),text);});
const {NotesScreen}=require('../components/notes/notes-screen.tsx');
test('notes has discoverable navigation, creation and accessible loading',()=>{const html=renderToStaticMarkup(React.createElement(AppRouterContext.Provider,{value:router},React.createElement(WorkspaceShell,{section:'Notes'},React.createElement(NotesScreen))));for(const text of ['href="/notes"','Create note','All notes','Personal notes','Loading notes','Workspace / Notes'])assert.ok(html.includes(text),text);});
test('project notes preserve context and link back to projects',()=>{const html=renderToStaticMarkup(React.createElement(AppRouterContext.Provider,{value:router},React.createElement(NotesScreen,{project:12})));assert.ok(html.includes('Project notes'));assert.ok(html.includes('Back to projects'));assert.ok(html.includes('href="/notes/new?project_id=12"'));assert.ok(!html.includes('role="dialog"'));});
