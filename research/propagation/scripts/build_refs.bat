@echo off
rem Build NTIA p528 and itm as DLLs with MSVC (x64). Run from research\propagation.
call "C:\Program Files\Microsoft Visual Studio\18\Enterprise\VC\Auxiliary\Build\vcvars64.bat" >nul
if not exist .cache\build mkdir .cache\build
cd .cache\build
cl /nologo /O2 /EHsc /LD /I..\src\p528\include ..\src\p528\src\p528\*.cpp ..\src\p528\src\p676\*.cpp ..\src\p528\src\p835\*.cpp /Fe:p528.dll >p528_build.log || (type p528_build.log & exit /b 1)
del *.obj
cl /nologo /O2 /EHsc /LD /I..\src\itm\include ..\src\itm\src\*.cpp /Fe:itm.dll >itm_build.log || (type itm_build.log & exit /b 1)
del *.obj
echo built
