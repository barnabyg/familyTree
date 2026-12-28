export const header = `0 HEAD
1 SOUR Hearth
1 GEDC
2 VERS 5.5.1
2 FORM LINEAGE-LINKED
1 CHAR UTF-8`;
export const demo = `${header}
0 @I1@ INDI
1 NAME Clara /Vale/
1 NAME Clara /Brooks/
1 BIRT
2 DATE ABT 1840
2 PLAC York, England
2 SOUR @S1@
1 RESI
2 DATE 1871
2 PLAC Leeds, England
2 SOUR @S1@
1 OBJE @M1@
1 FAMS @F1@
0 @I2@ INDI
1 NAME Arthur /Vale/
1 BIRT
2 DATE 1837
2 SOUR @S1@
3 PAGE Household 12
1 BIRT
2 DATE 1839
2 SOUR @S2@
3 PAGE Entry 45
1 FAMS @F1@
0 @I3@ INDI
1 NAME Clara /Vale/
1 BIRT
2 DATE 1865
1 FAMC @F1@
0 @I4@ INDI
1 NAME Edith /Stone/
1 BIRT
2 DATE ABT 1810
2 PLAC Ripon
2 SOUR @S2@
3 PAGE Entry 17
0 @I5@ INDI
1 NAME Walter /Vale/
0 @I6@ INDI
1 NAME Edith /Stone/
1 BIRT
2 DATE 1811
2 PLAC Ripon
1 OCCU Weaver
0 @F2@ FAM
1 WIFE @I4@
1 HUSB @I5@
1 CHIL @I2@
2 _MREL birth
3 SOUR @S2@
4 PAGE Entry 17
0 @F1@ FAM
1 WIFE @I1@
1 HUSB @I2@
1 CHIL @I3@
0 @S1@ SOUR
1 TITL Synthetic census
1 REPO @R1@
0 @S2@ SOUR
1 TITL Vale Family Tree
1 NOTE Transcribed from a relative's chart.
0 @R1@ REPO
1 NAME Vale Local Archive
0 @M1@ OBJE
1 FILE portrait.jpg
0 TRLR
`;
